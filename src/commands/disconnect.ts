// ============================================================================
// /disconnect command — Disconnect wallet and clear WC session.
// ============================================================================

import type { BotContext } from '../types.js';

export const disconnectCommand = async (ctx: BotContext): Promise<void> => {
    const userId = ctx.from?.id;
    if (!userId) {
        await ctx.reply('Could not identify your account.');
        return;
    }

    const { persistence, walletConnect } = ctx.services;

    const wallet = await persistence.getWallet(userId);
    if (!wallet) {
        await ctx.reply('No wallet connected.');
        return;
    }

    if (wallet.wcSessionTopic) {
        try {
            await walletConnect.disconnectSession(wallet.wcSessionTopic);
        } catch {
            // Session may already be expired
        }
    }

    await persistence.unlinkWallet(userId);
    await ctx.reply('Wallet disconnected successfully.');
};
