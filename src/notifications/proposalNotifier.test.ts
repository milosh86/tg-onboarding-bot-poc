// ============================================================================
// Tests for ProposalNotifier.
// ============================================================================

import type { InlineKeyboard } from 'grammy';
import pino from 'pino';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { InMemoryPersistenceStore } from '../adapters/inMemoryPersistenceStore.js';
import type {
    IAragonClient,
    IDao,
    IProposal,
    ITelegramSender,
} from '../ports/index.js';
import { ProposalNotifier } from './proposalNotifier.js';

type KeyboardButton = { text: string; callback_data?: string; url?: string };

function flattenButtons(keyboard: InlineKeyboard | undefined): KeyboardButton[] {
    if (!keyboard) return [];
    const rows = (keyboard as unknown as { inline_keyboard: KeyboardButton[][] })
        .inline_keyboard;
    return rows.flat();
}

const silentLogger = pino({ level: 'silent' });

const DAO_A: IDao = {
    id: 'polygon-mainnet-0xaaaa000000000000000000000000000000000000',
    address: '0xaaaa000000000000000000000000000000000000',
    network: 'polygon-mainnet',
    name: 'DAO Alpha',
    plugins: [],
};

const DAO_B: IDao = {
    id: 'ethereum-mainnet-0xbbbb000000000000000000000000000000000000',
    address: '0xbbbb000000000000000000000000000000000000',
    network: 'ethereum-mainnet',
    name: 'DAO Beta',
    plugins: [],
};

function makeProposal(id: string, title = `Proposal ${id}`): IProposal {
    return {
        id,
        title,
        startDate: 0,
        endDate: 0,
        pluginAddress: '0x0',
    };
}

function makeMocks(overrides: {
    getProposals?: IAragonClient['getProposals'];
    getDao?: IAragonClient['getDao'];
    sendMessage?: ITelegramSender['sendMessage'];
} = {}) {
    const aragon: IAragonClient = {
        getDao: overrides.getDao ?? vi.fn(async (id: string) => {
            if (id === DAO_A.id) return DAO_A;
            if (id === DAO_B.id) return DAO_B;
            throw new Error(`Unknown DAO ${id}`);
        }),
        getProposals:
            overrides.getProposals ?? vi.fn(async () => [] as IProposal[]),
        getMembers: vi.fn(),
    };
    const sendMessage = (overrides.sendMessage ?? vi.fn(async () => 1)) as Mock;
    const telegram: ITelegramSender = {
        sendMessage,
        sendPhoto: vi.fn(),
        deleteMessage: vi.fn(),
    };
    return { aragon, telegram, sendMessage };
}

describe('ProposalNotifier', () => {
    let persistence: InMemoryPersistenceStore;

    beforeEach(() => {
        persistence = new InMemoryPersistenceStore();
    });

    it('first run seeds the seen-set and sends no messages', async () => {
        await persistence.addUserDao(100, DAO_A.id);
        const { aragon, telegram, sendMessage } = makeMocks({
            getProposals: vi.fn(async () => [makeProposal('p1'), makeProposal('p2')]),
        });

        const notifier = new ProposalNotifier(aragon, persistence, telegram, silentLogger, 1000);
        await notifier.tick();

        expect(sendMessage).not.toHaveBeenCalled();
        expect(await persistence.getSeenProposalIds(DAO_A.id)).toEqual(['p1', 'p2']);
    });

    it('notifies every enabled subscriber on subsequent runs when a new proposal appears', async () => {
        await persistence.addUserDao(100, DAO_A.id);
        await persistence.addUserDao(200, DAO_A.id);
        await persistence.setSeenProposalIds(DAO_A.id, ['p1']);

        const { aragon, telegram, sendMessage } = makeMocks({
            getProposals: vi.fn(async () => [makeProposal('p2', 'Shiny new one'), makeProposal('p1')]),
        });

        const notifier = new ProposalNotifier(aragon, persistence, telegram, silentLogger, 1000);
        await notifier.tick();

        expect(sendMessage).toHaveBeenCalledTimes(2);
        const recipients = sendMessage.mock.calls.map((c) => c[0]).sort();
        expect(recipients).toEqual([100, 200]);
        const [, text] = sendMessage.mock.calls[0]!;
        expect(text).toContain('DAO Alpha');
        expect(text).toContain('Shiny new one');
    });

    it('does not send to a subscriber who disabled notifications for the DAO', async () => {
        await persistence.addUserDao(100, DAO_A.id);
        await persistence.addUserDao(200, DAO_A.id);
        await persistence.setNotificationsEnabled(200, DAO_A.id, false);
        await persistence.setSeenProposalIds(DAO_A.id, ['p1']);

        const { aragon, telegram, sendMessage } = makeMocks({
            getProposals: vi.fn(async () => [makeProposal('p2'), makeProposal('p1')]),
        });

        const notifier = new ProposalNotifier(aragon, persistence, telegram, silentLogger, 1000);
        await notifier.tick();

        expect(sendMessage).toHaveBeenCalledTimes(1);
        expect(sendMessage.mock.calls[0]![0]).toBe(100);
    });

    it('skips DAOs where every subscriber disabled notifications', async () => {
        await persistence.addUserDao(100, DAO_A.id);
        await persistence.setNotificationsEnabled(100, DAO_A.id, false);

        const getProposals = vi.fn(async () => [] as IProposal[]);
        const { aragon, telegram } = makeMocks({ getProposals });

        const notifier = new ProposalNotifier(aragon, persistence, telegram, silentLogger, 1000);
        await notifier.tick();

        expect(getProposals).not.toHaveBeenCalled();
    });

    it('continues processing other DAOs when one fails', async () => {
        await persistence.addUserDao(100, DAO_A.id);
        await persistence.addUserDao(100, DAO_B.id);
        await persistence.setSeenProposalIds(DAO_B.id, ['old']);

        const getProposals = vi.fn(async (daoId: string) => {
            if (daoId === DAO_A.id) throw new Error('boom');
            return [makeProposal('new')];
        });
        const { aragon, telegram, sendMessage } = makeMocks({ getProposals });

        const notifier = new ProposalNotifier(aragon, persistence, telegram, silentLogger, 1000);
        await notifier.tick();

        expect(sendMessage).toHaveBeenCalledTimes(1);
        expect(sendMessage.mock.calls[0]![0]).toBe(100);
    });

    it('continues notifying other subscribers when one send fails', async () => {
        await persistence.addUserDao(100, DAO_A.id);
        await persistence.addUserDao(200, DAO_A.id);
        await persistence.setSeenProposalIds(DAO_A.id, ['p1']);

        const sendMessage = vi.fn(async (chatId: number) => {
            if (chatId === 100) throw new Error('blocked');
            return 1;
        });
        const { aragon, telegram } = makeMocks({
            getProposals: vi.fn(async () => [makeProposal('p2')]),
            sendMessage,
        });

        const notifier = new ProposalNotifier(aragon, persistence, telegram, silentLogger, 1000);
        await notifier.tick();

        expect(sendMessage).toHaveBeenCalledTimes(2);
        expect(sendMessage.mock.calls.map((c) => c[0]).sort()).toEqual([100, 200]);
    });

    it('includes summary in the message body and omits the details button when description is missing', async () => {
        await persistence.addUserDao(100, DAO_A.id);
        await persistence.setSeenProposalIds(DAO_A.id, ['p1']);

        const proposal: IProposal = {
            ...makeProposal('p2', 'Shiny new one'),
            summary: 'Short context blurb.',
        };
        const { aragon, telegram, sendMessage } = makeMocks({
            getProposals: vi.fn(async () => [proposal]),
        });

        const notifier = new ProposalNotifier(aragon, persistence, telegram, silentLogger, 1000);
        await notifier.tick();

        expect(sendMessage).toHaveBeenCalledTimes(1);
        const [, text, keyboard] = sendMessage.mock.calls[0]!;
        expect(text).toContain('Shiny new one');
        expect(text).toContain('Short context blurb.');

        const buttons = flattenButtons(keyboard as InlineKeyboard | undefined);
        expect(buttons.some((b) => b.text === 'See details')).toBe(false);
        expect(buttons.some((b) => b.text === 'Open proposal' && b.url)).toBe(true);
    });

    it('adds a See details button with a token callback when description is present', async () => {
        await persistence.addUserDao(100, DAO_A.id);
        await persistence.setSeenProposalIds(DAO_A.id, ['p1']);

        const proposal: IProposal = {
            ...makeProposal('p2'),
            summary: 'sum',
            description: 'Full proposal body — this can be arbitrarily long.',
        };
        const { aragon, telegram, sendMessage } = makeMocks({
            getProposals: vi.fn(async () => [proposal]),
        });

        const notifier = new ProposalNotifier(aragon, persistence, telegram, silentLogger, 1000);
        await notifier.tick();

        const [, , keyboard] = sendMessage.mock.calls[0]!;
        const buttons = flattenButtons(keyboard as InlineKeyboard | undefined);
        const detailsButton = buttons.find((b) => b.text === 'See details');
        expect(detailsButton).toBeDefined();
        expect(detailsButton!.callback_data).toMatch(/^pd:[0-9a-f]+$/);
        // callback_data must fit within Telegram's 64-byte limit
        expect(detailsButton!.callback_data!.length).toBeLessThanOrEqual(64);

        const token = detailsButton!.callback_data!.slice('pd:'.length);
        expect(notifier.getDescription(token)).toBe(proposal.description);
    });

    it('treats whitespace-only description as absent', async () => {
        await persistence.addUserDao(100, DAO_A.id);
        await persistence.setSeenProposalIds(DAO_A.id, ['p1']);

        const proposal: IProposal = {
            ...makeProposal('p2'),
            description: '   \n  ',
        };
        const { aragon, telegram, sendMessage } = makeMocks({
            getProposals: vi.fn(async () => [proposal]),
        });

        const notifier = new ProposalNotifier(aragon, persistence, telegram, silentLogger, 1000);
        await notifier.tick();

        const [, , keyboard] = sendMessage.mock.calls[0]!;
        const buttons = flattenButtons(keyboard as InlineKeyboard | undefined);
        expect(buttons.some((b) => b.text === 'See details')).toBe(false);
    });
});
