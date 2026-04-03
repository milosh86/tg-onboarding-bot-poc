// ============================================================================
// Wallet connection conversation.
// Handles WalletConnect pairing, QR code generation, and session establishment.
// ============================================================================

import { InlineKeyboard, InputFile } from 'grammy';
import QRCode from 'qrcode';
import { Network, networkToChainId } from '../contracts';
import type { Hex } from '../ports';
import type { BotConversation, ConversationContext } from '../types.js';
import { truncateAddress } from '../utils';

const WC_SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const supportedChainIds = Object.values(Network).map(networkToChainId);

export const connectWalletConversation = async (
    conversation: BotConversation,
    ctx: ConversationContext,
): Promise<void> => {
    const { walletConnect, persistence } = ctx.services;
    const userId = ctx.from?.id;

    if (!userId) {
        await ctx.reply('Could not identify your Telegram account.');
        return;
    }

    // Check existing wallet
    const existing = await conversation.external(() =>
        persistence.getWallet(userId),
    );
    if (existing?.wcSessionTopic) {
        const address = await conversation.external(() =>
            walletConnect.getSessionAddress(existing.wcSessionTopic!),
        );

        if (address) {
            await ctx.reply(
                `You're already connected with wallet ${truncateAddress(address)}.`,
                {
                    reply_markup: new InlineKeyboard()
                        .text('Disconnect', 'wallet:disconnect')
                        .text('Keep', 'wallet:keep'),
                },
            );

            const response =
                await conversation.waitForCallbackQuery(/^wallet:/);
            if (response.match === 'wallet:keep') {
                await response.answerCallbackQuery('Keeping current wallet.');
                return;
            }

            await conversation.external(() =>
                walletConnect.disconnectSession(existing.wcSessionTopic!),
            );
            await conversation.external(() => persistence.unlinkWallet(userId));
            await response.answerCallbackQuery('Wallet disconnected.');
        }
    }

    await ctx.reply('Connecting your wallet via WalletConnect...');

    // Create WC pairing
    let uri: string;
    let topic: string;

    try {
        const result = await conversation.external(() =>
            walletConnect.createPairing(supportedChainIds),
        );
        uri = result.uri;
        topic = result.topic;
    } catch {
        await ctx.reply(
            'Failed to create wallet connection. Please try again later.',
        );
        return;
    }

    // Send QR code for desktop users
    const qrBuffer = await conversation.external(() =>
        QRCode.toBuffer(uri, { width: 300, margin: 2 }),
    );
    await ctx.replyWithPhoto(new InputFile(qrBuffer, 'qrcode.png'), {
        caption:
            'Scan this QR code with your mobile wallet, or tap the button below.',
        reply_markup: new InlineKeyboard().url('Open in Wallet', `wc:${uri}`),
    });

    // Get connected address from the session
    const address = await conversation.external(() =>
        walletConnect.getSessionAddress(topic),
    );

    if (!address) {
        await ctx.reply(
            'Wallet connection timed out. Use /connect to try again.',
        );
        return;
    }

    // Store wallet link
    const sessionExpiry = new Date(Date.now() + WC_SESSION_DURATION_MS);
    await conversation.external(() =>
        persistence.linkWallet(userId, address as Hex, topic, sessionExpiry),
    );

    await ctx.reply(
        `Wallet connected: ${truncateAddress(address)}\n\nUse /onboard in a DAO group to start onboarding, or /status to check your current status.`,
    );
};
