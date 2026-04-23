// ============================================================================
// /dao command — List tracked DAOs, switch the active one, and toggle
// per-DAO proposal notifications.
// ============================================================================

import { InlineKeyboard } from 'grammy';
import type { IUserDao } from '../ports/index.js';
import type { BotContext } from '../types.js';
import { escapeMarkdown } from '../utils/index.js';

const NO_DAOS_MESSAGE =
    "You're not tracking any DAOs yet. Open your DAO's page on app.aragon.org and tap 'Open in Telegram' to get started.";

const LIST_HEADER =
    '*Your tracked DAOs* — tap the name to switch, the bell to toggle notifications:';

function buildKeyboard(
    daos: IUserDao[],
    activeDaoId: string | undefined,
): InlineKeyboard {
    const keyboard = new InlineKeyboard();
    for (const dao of daos) {
        const isActive = dao.daoId === activeDaoId;
        const switchLabel = isActive ? `• ${dao.daoId}` : dao.daoId;
        const bell = dao.notificationsEnabled ? '🔔' : '🔕';
        keyboard
            .text(switchLabel, `d:${dao.daoId}`)
            .text(bell, `n:${dao.daoId}`)
            .row();
    }
    return keyboard;
}

export const daoCommand = async (ctx: BotContext): Promise<void> => {
    const userId = ctx.from?.id;
    if (!userId) return;

    const daos = await ctx.services.persistence.getUserDaos(userId);

    if (daos.length === 0) {
        await ctx.reply(NO_DAOS_MESSAGE);
        return;
    }

    await ctx.reply(LIST_HEADER, {
        parse_mode: 'Markdown',
        reply_markup: buildKeyboard(daos, ctx.session.activeDaoId),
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
    await ctx.editMessageText(
        `*Active DAO:* ${escapeMarkdown(daoName)}\n\nUse /onboard, /status, or /proposals.`,
        { parse_mode: 'Markdown' },
    );
};

export const notificationsToggleCallback = async (
    ctx: BotContext,
): Promise<void> => {
    const data = ctx.callbackQuery?.data ?? '';
    const daoId = data.replace('n:', '');
    const userId = ctx.from?.id;

    if (!userId || !daoId) {
        await ctx.answerCallbackQuery();
        return;
    }

    const current = await ctx.services.persistence.getUserDao(userId, daoId);
    if (!current) {
        await ctx.answerCallbackQuery("You're not tracking that DAO.");
        return;
    }

    const next = !current.notificationsEnabled;
    await ctx.services.persistence.setNotificationsEnabled(userId, daoId, next);
    await ctx.answerCallbackQuery(
        next ? 'Notifications enabled' : 'Notifications disabled',
    );

    const daos = await ctx.services.persistence.getUserDaos(userId);
    await ctx.editMessageReplyMarkup({
        reply_markup: buildKeyboard(daos, ctx.session.activeDaoId),
    });
};
