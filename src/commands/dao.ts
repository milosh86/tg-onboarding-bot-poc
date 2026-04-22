// ============================================================================
// /dao command — List tracked DAOs and switch the active one.
// ============================================================================

import { InlineKeyboard } from 'grammy';
import type { BotContext } from '../types.js';

const NO_DAOS_MESSAGE =
    "You're not tracking any DAOs yet. Open your DAO's page on app.aragon.org and tap 'Open in Telegram' to get started.";

export const daoCommand = async (ctx: BotContext): Promise<void> => {
    const userId = ctx.from?.id;
    if (!userId) return;

    const daos = await ctx.services.persistence.getUserDaos(userId);

    if (daos.length === 0) {
        await ctx.reply(NO_DAOS_MESSAGE);
        return;
    }

    const activeDaoId = ctx.session.activeDaoId;
    const keyboard = new InlineKeyboard();

    for (const dao of daos) {
        const isActive = dao.daoId === activeDaoId;
        const label = isActive ? `• ${dao.daoId}` : dao.daoId;
        keyboard.text(label, `d:${dao.daoId}`).row();
    }

    await ctx.reply('*Your tracked DAOs* — tap one to switch:', {
        parse_mode: 'Markdown',
        reply_markup: keyboard,
    });
};

export const daoSwitchCallback = async (ctx: BotContext): Promise<void> => {
    const data = ctx.callbackQuery?.data ?? '';
    const daoId = data.replace('d:', '');
    const userId = ctx.from?.id;

    if (!userId || !daoId) {
        await ctx.answerCallbackQuery();
        return;
    }

    let daoName = daoId;
    try {
        const dao = await ctx.services.aragon.getDao(daoId);
        daoName = dao.name;
    } catch {
        await ctx.answerCallbackQuery('DAO not found.');
        return;
    }

    ctx.session.activeDaoId = daoId;
    await ctx.answerCallbackQuery(`Switched to ${daoName}`);
    await ctx.editMessageText(`*Active DAO:* ${daoName}\n\nUse /onboard, /status, or /proposals.`, {
        parse_mode: 'Markdown',
    });
};
