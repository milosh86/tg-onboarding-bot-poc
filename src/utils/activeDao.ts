import type { IDao } from '../ports/index.js';
import type { BotContext } from '../types.js';

const NO_DAO_MESSAGE =
    "You're not tracking any DAO right now. Open your DAO's page on app.aragon.org and tap 'Open in Telegram' to get started.";

export async function getActiveDao(
    ctx: BotContext,
): Promise<IDao | null> {
    const userId = ctx.from?.id;
    const daoId = ctx.session.activeDaoId;

    if (!userId || !daoId) {
        await ctx.reply(NO_DAO_MESSAGE);
        return null;
    }

    try {
        return await ctx.services.aragon.getDao(daoId);
    } catch {
        ctx.session.activeDaoId = undefined;
        await ctx.reply(NO_DAO_MESSAGE);
        return null;
    }
}
