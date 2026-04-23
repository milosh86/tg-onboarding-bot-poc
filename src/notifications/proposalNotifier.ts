// ============================================================================
// Proposal notifier — polls the Aragon backend for new proposals per tracked
// DAO and DMs every subscriber with notifications enabled.
// ============================================================================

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

export class ProposalNotifier {
    private timer: NodeJS.Timeout | null = null;
    private running = false;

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

    private async broadcast(
        daoName: string,
        network: string,
        daoAddress: string,
        proposal: IProposal,
        tgUserIds: number[],
    ): Promise<void> {
        const text = `🗳 New proposal in *${daoName}*\n\n*${proposal.title}*`;
        const url = `https://app.aragon.org/dao/${network}/${daoAddress}/proposals`;
        const keyboard = new InlineKeyboard().url('Open proposal', url);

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
