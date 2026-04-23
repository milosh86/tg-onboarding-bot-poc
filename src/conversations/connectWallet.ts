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

// Only wallets with confirmed HTTPS universal links are included here.
// Custom schemes (oneinch://, uniswap://, etc.) and wallets using proprietary
// protocols (Coinbase WalletLink) don't work reliably in Telegram inline buttons.
const WALLET_DEEP_LINKS = [
    { name: 'MetaMask', url: (uri: string) => `https://metamask.app.link/wc?uri=${encodeURIComponent(uri)}` },
    { name: 'Rainbow', url: (uri: string) => `https://rnbwapp.com/wc?uri=${encodeURIComponent(uri)}` },
    { name: 'Trust Wallet', url: (uri: string) => `https://link.trustwallet.com/wc?uri=${encodeURIComponent(uri)}` },
];

function buildWalletKeyboard(uri: string): InlineKeyboard {
    const kb = new InlineKeyboard();
    for (let i = 0; i < WALLET_DEEP_LINKS.length; i += 2) {
        const a = WALLET_DEEP_LINKS[i];
        const b = WALLET_DEEP_LINKS[i + 1];
        if (b) {
            kb.url(a.name, a.url(uri)).url(b.name, b.url(uri)).row();
        } else {
            kb.url(a.name, a.url(uri)).row();
        }
    }
    return kb;
}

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
            if (response.callbackQuery.data === 'wallet:keep') {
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

    // Step 1: create pairing and get the URI immediately
    let uri: string;
    let pairingTopic: string;

    try {
        const result = await conversation.external(() =>
            walletConnect.createPairingUri(supportedChainIds),
        );
        uri = result.uri;
        pairingTopic = result.pairingTopic;
    } catch {
        await ctx.reply(
            'Failed to create wallet connection. Please try again later.',
        );
        return;
    }

    // Step 2: show QR code and wallet deep links before waiting for approval
    const qrBuffer = await conversation.external(() =>
        QRCode.toBuffer(uri, { width: 300, margin: 2 }),
    );
    await ctx.replyWithPhoto(new InputFile(qrBuffer, 'qrcode.png'), {
        caption: 'Scan the QR code, or tap a button below to open your wallet.\n\nIf the button opens the app without a connection prompt, copy the URI below and paste it into your wallet\'s WalletConnect scanner.',
        reply_markup: buildWalletKeyboard(uri),
    });
    await ctx.reply(`<code>${uri}</code>`, { parse_mode: 'HTML' });

    // Step 3: wait for the wallet to approve the session
    let topic: string;
    let address: Hex;

    try {
        const session = await conversation.external(() =>
            walletConnect.awaitSession(pairingTopic),
        );
        topic = session.topic;
        address = session.address;
    } catch {
        await ctx.reply(
            'Wallet connection timed out or was rejected. Use /connect to try again.',
        );
        return;
    }

    // Store wallet link
    const sessionExpiry = new Date(Date.now() + WC_SESSION_DURATION_MS);
    await conversation.external(() =>
        persistence.linkWallet(userId, address, topic, sessionExpiry),
    );

    await ctx.reply(
        `Wallet connected: ${truncateAddress(address)}\n\nUse /onboard in a DAO group to start onboarding, or /status to check your current status.`,
    );
};
