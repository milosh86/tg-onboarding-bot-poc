// ============================================================================
// /start command — Entry point. Parses optional DAO deep-link payload.
// ============================================================================

import { InlineKeyboard } from 'grammy';
import type { BotContext } from '../types.js';

// Matches "network-0xAddress", e.g. "polygon-mainnet-0xAbc123..."
const DAO_ID_REGEX = /^[a-z]+-[a-z]+-0x[a-fA-F0-9]{40}$/;

const COLD_START_MESSAGE =
    "Welcome! I help you participate in DAO governance.\n\nOpen your DAO's page on app.aragon.org and tap *'Open in Telegram'* to get started.";

export const startCommand = async (ctx: BotContext): Promise<void> => {
    const userId = ctx.from?.id;
    if (!userId) return;

    const payload = ctx.match as string | undefined;

    if (payload && DAO_ID_REGEX.test(payload)) {
        await handleDaoPayload(ctx, userId, payload);
        return;
    }

    // No payload — show tracked DAOs or redirect to app
    const daos = await ctx.services.persistence.getUserDaos(userId);

    if (daos.length === 0) {
        await ctx.reply(COLD_START_MESSAGE, { parse_mode: 'Markdown' });
        return;
    }

    const activeDaoId = ctx.session.activeDaoId;
    const keyboard = new InlineKeyboard();
    for (const dao of daos) {
        const isActive = dao.daoId === activeDaoId;
        const label = isActive ? `• ${dao.daoId}` : dao.daoId;
        keyboard.text(label, `d:${dao.daoId}`).row();
    }

    const name = ctx.from?.first_name ?? 'there';
    await ctx.reply(`Welcome back, ${name}! Your tracked DAOs:`, {
        reply_markup: keyboard,
    });
};

async function handleDaoPayload(
    ctx: BotContext,
    userId: number,
    daoId: string,
): Promise<void> {
    let daoName: string;
    try {
        const dao = await ctx.services.aragon.getDao(daoId);
        daoName = dao.name;
    } catch {
        await ctx.reply(
            "Couldn't find that DAO. Please check the link and try again.",
        );
        return;
    }

    const previousDaoId = ctx.session.activeDaoId;
    await ctx.services.persistence.addUserDao(userId, daoId);
    ctx.session.activeDaoId = daoId;

    const lines = [`You're now tracking *${daoName}*.`];

    if (previousDaoId && previousDaoId !== daoId) {
        lines.push(`_(previously tracking \`${previousDaoId}\`)_`);
        lines.push('');
        lines.push('Switch anytime with /dao.');
    }

    lines.push('');
    lines.push('*What you can do:*');
    lines.push('/connect — Connect your wallet');
    lines.push('/onboard — Complete DAO onboarding');
    lines.push('/status — Check your onboarding status');
    lines.push('/proposals — View active proposals');

    await ctx.reply(lines.join('\n'), { parse_mode: 'Markdown' });
}
