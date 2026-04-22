// ============================================================================
// /onboard command — Detect which onboarding flow is needed and start it.
// ============================================================================

import { zeroAddress } from 'viem';
import { type Network, networkToChainId } from '../contracts/index.js';
import { delegationOnboarding } from '../conversations/delegationOnboarding.js';
import { escrowLockOnboarding } from '../conversations/escrowLockOnboarding.js';
import type { Hex } from '../ports/index.js';
import type { BotConversation, ConversationContext } from '../types.js';
import { getActiveDao } from '../utils/activeDao.js';

// This is used as the grammy conversation entry point.
// It auto-detects which onboarding flow the user needs.
export const onboardConversation = async (
    conversation: BotConversation,
    ctx: ConversationContext,
): Promise<void> => {
    const userId = ctx.from?.id;
    if (!userId) return;

    const { persistence, blockchain } = ctx.services;

    const wallet = await conversation.external(() =>
        persistence.getWallet(userId),
    );
    if (!wallet?.wcSessionTopic) {
        await ctx.reply(
            'Please connect your wallet first with /connect.',
        );
        return;
    }

    const dao = await conversation.external((outerCtx) => getActiveDao(outerCtx));
    if (!dao) return;

    const userAddress = wallet.walletAddress;
    const chainId = networkToChainId(dao.network as Network);

    for (const plugin of dao.plugins) {
        if (!plugin.governanceTokenAddress) {
            continue;
        }

        const govToken = plugin.governanceTokenAddress as Hex;

        const displayToken = (plugin.underlyingTokenAddress ?? plugin.governanceTokenAddress) as Hex;
        const [decimals, symbol] = await conversation.external(() =>
            Promise.all([
                blockchain.getDecimals(chainId, displayToken),
                blockchain.getSymbol(chainId, displayToken),
            ]),
        );

        if (plugin.votingEscrowAddress && plugin.underlyingTokenAddress) {
            const escrow = plugin.votingEscrowAddress as Hex;
            const underlying = plugin.underlyingTokenAddress as Hex;

            const balance = await conversation.external(() =>
                blockchain.getBalance(chainId, underlying, userAddress),
            );

            if (balance > 0n) {
                await escrowLockOnboarding(conversation, ctx, {
                    underlyingTokenAddress: underlying,
                    governanceTokenAddress: govToken,
                    votingEscrowAddress: escrow,
                    network: dao.network as Network,
                    decimals,
                    symbol,
                });
                return;
            }
        }

        const delegate = await conversation.external(() =>
            blockchain.getDelegate(chainId, govToken, userAddress),
        );

        if (delegate === zeroAddress || delegate === ('0x' as Hex)) {
            const govBalance = await conversation.external(() =>
                blockchain.getBalance(chainId, govToken, userAddress),
            );

            if (govBalance > 0n) {
                await delegationOnboarding(conversation, ctx, {
                    tokenAddress: govToken,
                    network: dao.network as Network,
                    decimals,
                    symbol,
                });
                return;
            }
        }
    }

    await ctx.reply(
        "You're all set! No onboarding actions needed. Use /status to see your current state.",
    );
};
