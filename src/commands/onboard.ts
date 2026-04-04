// ============================================================================
// /onboard command — Detect which onboarding flow is needed and start it.
// ============================================================================

import { zeroAddress } from 'viem';
import { type Network, networkToChainId } from '../contracts/index.js';
import { delegationOnboarding } from '../conversations/delegationOnboarding.js';
import { lockToVoteOnboarding } from '../conversations/lockToVoteOnboarding.js';
import { wrapOnboarding } from '../conversations/wrapOnboarding.js';
import type { Hex } from '../ports/index.js';
import type { BotConversation, ConversationContext } from '../types.js';

// This is used as the grammy conversation entry point.
// It auto-detects which onboarding flow the user needs.
export const onboardConversation = async (
    conversation: BotConversation,
    ctx: ConversationContext,
): Promise<void> => {
    const userId = ctx.from?.id;
    const chatId = ctx.chat?.id;
    if (!userId || !chatId) {
        return;
    }

    const { persistence, blockchain, aragon } = ctx.services;

    const wallet = await conversation.external(() =>
        persistence.getWallet(userId),
    );
    if (!wallet?.wcSessionTopic) {
        await ctx.reply(
            'Please connect your wallet first with /connect in a DM with me.',
        );
        return;
    }

    const registration = await conversation.external(() =>
        persistence.getDaoByChat(chatId),
    );
    if (!registration) {
        await ctx.reply(
            'No DAO is linked to this group. An admin can use /register to link one.',
        );
        return;
    }

    const dao = await conversation.external(() =>
        aragon.getDao(registration.daoId),
    );

    const userAddress = wallet.walletAddress;
    const chainId = networkToChainId(dao.network as Network);

    // TODO: Fetch decimals and symbol from chain in production.
    // For now use defaults that work for most governance tokens.
    const decimals = 18;
    const symbol = 'TOKEN';

    for (const plugin of dao.plugins) {
        // Check Token Wrap flow
        if (plugin.governanceTokenAddress && plugin.underlyingTokenAddress) {
            const govToken = plugin.governanceTokenAddress as Hex;
            const underlying = plugin.underlyingTokenAddress as Hex;

            const [votes, balance] = await conversation.external(() =>
                Promise.all([
                    blockchain.getVotes(chainId, govToken, userAddress),
                    blockchain.getBalance(chainId, underlying, userAddress),
                ]),
            );

            if (votes === 0n && balance > 0n) {
                await wrapOnboarding(conversation, ctx, {
                    governanceTokenAddress: govToken,
                    underlyingTokenAddress: underlying,
                    network: dao.network as Network,
                    decimals,
                    symbol,
                });
                return;
            }

            // Check Delegation flow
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

        // Check Lock-to-Vote flow
        if (plugin.lockManagerAddress && plugin.governanceTokenAddress) {
            const lockManager = plugin.lockManagerAddress as Hex;
            const token = plugin.governanceTokenAddress as Hex;

            const [lockedBalance, balance] = await conversation.external(() =>
                Promise.all([
                    blockchain.getLockedBalance(
                        chainId,
                        lockManager,
                        userAddress,
                    ),
                    blockchain.getBalance(chainId, token, userAddress),
                ]),
            );

            if (lockedBalance === 0n && balance > 0n) {
                await lockToVoteOnboarding(conversation, ctx, {
                    tokenAddress: token,
                    lockManagerAddress: lockManager,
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
