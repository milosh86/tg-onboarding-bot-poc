// ============================================================================
// Proposal notifier — polls the Aragon backend for new proposals per tracked
// DAO and DMs every subscriber with notifications enabled.
// ============================================================================

import { randomBytes } from 'node:crypto';
import { InlineKeyboard } from 'grammy';
import type { Logger } from 'pino';
import type {
    IAragonClient,
    IPersistenceStore,
    IProposal,
    ITelegramSender,
} from '../ports/index.js';

const PROPOSAL_PAGE_LIMIT = 20;
const SEEN_WINDOW = 200;
const DESCRIPTION_CACHE_LIMIT = 500;

export class ProposalNotifier {
    private timer: NodeJS.Timeout | null = null;
    private running = false;
    // Telegram callback_data is limited to 64 bytes, so the full proposal
    // description cannot ride on the button. We keep it in a bounded in-memory
    // map and send a short token instead; the `pd:` callback looks it up.
    private readonly descriptions = new Map<string, string>();

    constructor(
        private readonly aragon: IAragonClient,
        private readonly persistence: IPersistenceStore,
        private readonly telegram: ITelegramSender,
        private readonly logger: Logger,
        private readonly intervalMs: number,
    ) {}

    start(): void {
        if (this.timer) return;
        this.logger.info({ intervalMs: this.intervalMs }, 'notifier: starting');
        this.timer = setInterval(() => {
            void this.tick();
        }, this.intervalMs);
    }

    stop(): void {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
            this.logger.info('notifier: stopped');
        }
    }

    getDescription(token: string): string | undefined {
        return this.descriptions.get(token);
    }

    async tick(): Promise<void> {
        if (this.running) return;
        this.running = true;
        try {
            const daoIds = await this.persistence.getDaoIdsWithSubscribers();
            for (const daoId of daoIds) {
                try {
                    await this.checkDao(daoId);
                } catch (err) {
                    this.logger.error({ err, daoId }, 'notifier: check failed');
                }
            }
        } catch (err) {
            this.logger.error({ err }, 'notifier: tick failed');
        } finally {
            this.running = false;
        }
    }

    private async checkDao(daoId: string): Promise<void> {
        const [proposals, seenIds] = await Promise.all([
            this.aragon.getProposals(daoId, { page: 1, limit: PROPOSAL_PAGE_LIMIT }),
            this.persistence.getSeenProposalIds(daoId),
        ]);

        const currentIds = proposals.map((p) => p.id);

        if (seenIds.length === 0) {
            // First poll for this DAO — seed baseline, don't notify.
            await this.persistence.setSeenProposalIds(daoId, currentIds);
            return;
        }

        const seenSet = new Set(seenIds);
        const newProposals = proposals.filter((p) => !seenSet.has(p.id));

        if (newProposals.length > 0) {
            const subscribers = await this.persistence.getSubscribers(daoId);
            if (subscribers.length > 0) {
                const dao = await this.aragon.getDao(daoId);
                for (const proposal of newProposals) {
                    await this.broadcast(dao.name, dao.network, dao.address, proposal, subscribers);
                }
            }
        }

        const merged = Array.from(new Set([...currentIds, ...seenIds])).slice(
            0,
            SEEN_WINDOW,
        );
        await this.persistence.setSeenProposalIds(daoId, merged);
    }

    private cacheDescription(description: string): string {
        const token = randomBytes(6).toString('hex'); // 12 chars → fits in 64-byte callback_data
        this.descriptions.set(token, description);
        while (this.descriptions.size > DESCRIPTION_CACHE_LIMIT) {
            const oldest = this.descriptions.keys().next().value;
            if (oldest === undefined) break;
            this.descriptions.delete(oldest);
        }
        return token;
    }

    private buildMessage(
        daoName: string,
        proposal: IProposal,
    ): { text: string; keyboard: InlineKeyboard } {
        const lines = [
            `🗳 New proposal in *${daoName}*`,
            '',
            `*Title: ${proposal.title}*`,
        ];
        const summary = proposal.summary?.trim();
        if (summary) {
            lines.push('', `Summary: ${summary}`);
        }

        const keyboard = new InlineKeyboard();
        const description = proposal.description?.trim();
        if (description) {
            const token = this.cacheDescription(description);
            keyboard.text('See details', `pd:${token}`).row();
        }

        return { text: lines.join('\n'), keyboard };
    }

    private async broadcast(
        daoName: string,
        network: string,
        daoAddress: string,
        proposal: IProposal,
        tgUserIds: number[],
    ): Promise<void> {
        const { text, keyboard } = this.buildMessage(daoName, proposal);
        const url = `https://app.aragon.org/dao/${network}/${daoAddress}/proposals`;
        keyboard.url('Open proposal', url);

        for (const tgUserId of tgUserIds) {
            try {
                await this.telegram.sendMessage(tgUserId, text, keyboard);
            } catch (err) {
                this.logger.warn(
                    { err, tgUserId, proposalId: proposal.id },
                    'notifier: send failed',
                );
            }
        }
    }
}
