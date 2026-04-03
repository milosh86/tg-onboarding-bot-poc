// ============================================================================
// /register command — Link a DAO to this Telegram group (admin only).
// /unregister command — Unlink a DAO from this group (admin only).
// ============================================================================

import type { BotContext } from '../types.js';

const DAO_URL_REGEX = /dao\/([a-z-]+)\/(0x[a-fA-F0-9]{40})/;

const isGroupAdmin = async (ctx: BotContext): Promise<boolean> => {
    if (!ctx.chat || !ctx.from) {
        return false;
    }

    if (ctx.chat.type === 'private') {
        return true;
    }

    try {
        const member = await ctx.getChatMember(ctx.from.id);
        return member.status === 'administrator' || member.status === 'creator';
    } catch {
        return false;
    }
};

export const registerCommand = async (ctx: BotContext): Promise<void> => {
    const chatId = ctx.chat?.id;
    const userId = ctx.from?.id;
    if (!chatId || !userId) {
        return;
    }

    if (!(await isGroupAdmin(ctx))) {
        await ctx.reply('Only group administrators can register a DAO.');
        return;
    }

    const text = ctx.message?.text ?? '';
    const parts = text.split(/\s+/);
    const daoUrl = parts[1];

    if (!daoUrl) {
        await ctx.reply(
            'Usage: `/register <dao_url>`\n\nExample: `/register https://app.aragon.org/dao/polygon-mainnet/0x1234...`',
            { parse_mode: 'Markdown' },
        );
        return;
    }

    const match = daoUrl.match(DAO_URL_REGEX);
    if (!match) {
        await ctx.reply(
            'Invalid DAO URL format. Please provide a valid Aragon app URL.',
        );
        return;
    }

    const [, network, daoAddress] = match;
    const daoId = `${network}-${daoAddress}`;

    const { persistence, aragon } = ctx.services;

    try {
        // Fetch DAO details from Aragon backend
        const dao = await aragon.getDao(daoId);

        await persistence.registerDao({
            daoId: dao.id,
            daoAddress: dao.address,
            network: dao.network,
            pluginType: dao.pluginType,
            pluginAddress: dao.pluginAddress,
            tgChatId: chatId,
            adminTgUserId: userId,
            governanceTokenAddress: dao.governanceTokenAddress,
            underlyingTokenAddress: dao.underlyingTokenAddress,
            lockManagerAddress: dao.lockManagerAddress,
        });

        await ctx.reply(
            `DAO *${dao.name}* registered to this group!\n\nMembers can now use /onboard to get started.`,
            { parse_mode: 'Markdown' },
        );
    } catch {
        await ctx.reply(
            'Failed to register DAO. Please check the URL and try again.',
        );
    }
};

export const unregisterCommand = async (ctx: BotContext): Promise<void> => {
    const chatId = ctx.chat?.id;
    if (!chatId) {
        return;
    }

    if (!(await isGroupAdmin(ctx))) {
        await ctx.reply('Only group administrators can unregister a DAO.');
        return;
    }

    const { persistence } = ctx.services;

    const dao = await persistence.getDaoByChat(chatId);
    if (!dao) {
        await ctx.reply('No DAO is registered to this group.');
        return;
    }

    await persistence.unregisterDao(chatId);
    await ctx.reply('DAO unlinked from this group.');
};
