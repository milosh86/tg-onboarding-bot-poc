// ============================================================================
// /undelegate conversation — Delegates voting power back to the zero address.
// ============================================================================

import { InlineKeyboard } from 'grammy';
import { zeroAddress } from 'viem';
import { type Network, networkToChainId } from '../contracts/index.js';
import type { Hex } from '../ports/index.js';
import type { BotConversation, ConversationContext } from '../types.js';
import { getActiveDao } from '../utils/activeDao.js';
import { truncateAddress } from '../utils/format.js';

export const undelegateConversation = async (
    conversation: BotConversation,
    ctx: ConversationContext,
): Promise<void> => {
    const userId = ctx.from?.id;
    if (!userId) return;

    const { persistence, blockchain, walletConnect, txBuilder } = ctx.services;

    const wallet = await conversation.external(() =>
        persistence.getWallet(userId),
    );
    if (!wallet?.wcSessionTopic) {
        await ctx.reply('Please connect your wallet first with /connect.');
        return;
    }

    const dao = await conversation.external((outerCtx) => getActiveDao(outerCtx));
    if (!dao) return;

    const userAddress = wallet.walletAddress;
    const chainId = networkToChainId(dao.network as Network);

    for (const plugin of dao.plugins) {
        if (!plugin.governanceTokenAddress) continue;

        const tokenAddress = plugin.governanceTokenAddress as Hex;

        const delegate = await conversation.external(() =>
            blockchain.getDelegate(chainId, tokenAddress, userAddress),
        );

        if (delegate === zeroAddress || delegate === ('0x' as Hex)) {
            continue;
        }

        await ctx.reply(
            `*[${dao.name}]* Your voting power is currently delegated to ${truncateAddress(delegate)}.\n\nUndelegate (remove delegation)?`,
            {
                parse_mode: 'Markdown',
                reply_markup: new InlineKeyboard()
                    .text('Yes, undelegate', 'undelegate:confirm')
                    .text('Cancel', 'undelegate:cancel'),
            },
        );

        const choice = await conversation.waitForCallbackQuery(/^undelegate:/);
        await choice.answerCallbackQuery();

        if (choice.callbackQuery.data === 'undelegate:cancel') {
            await ctx.reply('Undelegation cancelled.');
            return;
        }

        await ctx.reply(
            '*Removing delegation*\nOpen your wallet to sign the transaction.',
            { parse_mode: 'Markdown' },
        );

        const undelegateTx = txBuilder.buildDelegate(tokenAddress, zeroAddress as Hex);

        try {
            await conversation.external(() =>
                walletConnect.switchChain(wallet.wcSessionTopic!, chainId),
            );
        } catch {
            await ctx.reply(
                'Network switch rejected or timed out. Please try again.',
            );
            return;
        }

        let txHash: Hex;
        try {
            txHash = await conversation.external(() =>
                walletConnect.requestTransaction(
                    wallet.wcSessionTopic!,
                    undelegateTx,
                    chainId,
                ),
            );
        } catch {
            await ctx.reply('Transaction rejected or timed out. Please try again.');
            return;
        }

        await ctx.reply('Waiting for confirmation...');
        const receipt = await conversation.external(() =>
            blockchain.waitForTransaction(chainId, txHash),
        );

        if (receipt.status === 'reverted') {
            await ctx.reply('Undelegation transaction failed. Please try again.');
            return;
        }

        await ctx.reply(
            'Voting power undelegated successfully. Your votes are no longer counted until you delegate again with /onboard.',
        );
        return;
    }

    await ctx.reply("You don't have any active delegations to remove.");
};
