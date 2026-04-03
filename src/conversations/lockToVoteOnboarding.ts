// ============================================================================
// Lock-to-Vote onboarding conversation.
// Mirrors useLockToVoteLockOnboardingCheck: locks tokens in the lock manager
// to participate in lock-to-vote governance.
// ============================================================================

import { InlineKeyboard } from 'grammy';
import { parseUnits } from 'viem';
import { type Network, networkToChainId } from '../contracts/index.js';
import type { Hex } from '../ports/index.js';
import type { BotConversation, ConversationContext } from '../types.js';
import { formatUnits } from '../utils/format.js';

interface ILockToVoteOnboardingParams {
    tokenAddress: Hex;
    lockManagerAddress: Hex;
    network: Network;
    decimals: number;
    symbol: string;
}

export const lockToVoteOnboarding = async (
    conversation: BotConversation,
    ctx: ConversationContext,
    params: ILockToVoteOnboardingParams,
): Promise<void> => {
    const { blockchain, walletConnect, txBuilder, persistence } = ctx.services;
    const userId = ctx.from?.id;
    if (!userId) {
        return;
    }

    const wallet = await conversation.external(() =>
        persistence.getWallet(userId),
    );
    if (!wallet?.wcSessionTopic) {
        await ctx.reply('Please connect your wallet first with /connect');
        return;
    }

    const userAddress = wallet.walletAddress;
    const chainId = networkToChainId(params.network);
    const { tokenAddress, lockManagerAddress, decimals, symbol } = params;

    // Step 1: Check eligibility
    const [lockedBalance, balance] = await conversation.external(() =>
        Promise.all([
            blockchain.getLockedBalance(
                chainId,
                lockManagerAddress,
                userAddress,
            ),
            blockchain.getBalance(chainId, tokenAddress, userAddress),
        ]),
    );

    if (lockedBalance > 0n) {
        await ctx.reply(
            `You already have ${formatUnits(lockedBalance, decimals)} ${symbol} locked. You're ready to vote!`,
        );
        return;
    }

    if (balance === 0n) {
        await ctx.reply(`You don't hold any ${symbol} tokens to lock.`);
        return;
    }

    const formattedBalance = formatUnits(balance, decimals);

    // Step 2: Ask amount
    await ctx.reply(
        `You hold *${formattedBalance} ${symbol}*. How much would you like to lock for voting?`,
        {
            parse_mode: 'Markdown',
            reply_markup: new InlineKeyboard()
                .text(`Lock All (${formattedBalance})`, 'lock:all')
                .row()
                .text('Custom Amount', 'lock:custom')
                .row()
                .text('Cancel', 'lock:cancel'),
        },
    );

    const amountCtx = await conversation.waitForCallbackQuery(/^lock:/);
    await amountCtx.answerCallbackQuery();

    if (amountCtx.match === 'lock:cancel') {
        await ctx.reply('Locking cancelled.');
        return;
    }

    let amount: bigint;

    if (amountCtx.match === 'lock:all') {
        amount = balance;
    } else {
        await ctx.reply(`Enter the amount of ${symbol} to lock:`);
        const amountMsg = await conversation.waitFor('message:text');
        try {
            amount = parseUnits(amountMsg.message.text, decimals);
            if (amount <= 0n || amount > balance) {
                await ctx.reply(
                    `Invalid amount. Must be between 0 and ${formattedBalance} ${symbol}.`,
                );
                return;
            }
        } catch {
            await ctx.reply('Invalid number. Please start over with /onboard.');
            return;
        }
    }

    const formattedAmount = formatUnits(amount, decimals);

    // Step 3: Approve transaction
    await ctx.reply(
        `*Step 1/2: Approve tokens*\nApproving ${formattedAmount} ${symbol} for locking.\nOpen your wallet to sign the transaction.`,
        { parse_mode: 'Markdown' },
    );

    const approveTx = txBuilder.buildApprove(
        tokenAddress,
        lockManagerAddress,
        amount,
    );

    let approveHash: Hex;
    try {
        approveHash = await conversation.external(() =>
            walletConnect.requestTransaction(wallet.wcSessionTopic!, approveTx),
        );
    } catch {
        await ctx.reply('Transaction rejected or timed out.', {
            reply_markup: new InlineKeyboard()
                .text('Retry', 'lock_retry:approve')
                .text('Cancel', 'lock_retry:cancel'),
        });
        const retry = await conversation.waitForCallbackQuery(/^lock_retry:/);
        await retry.answerCallbackQuery();
        if (retry.match === 'lock_retry:cancel') {
            return;
        }
        await ctx.reply('Please use /onboard to try again.');
        return;
    }

    await ctx.reply('Waiting for approval confirmation...');
    const approveReceipt = await conversation.external(() =>
        blockchain.waitForTransaction(chainId, approveHash),
    );

    if (approveReceipt.status === 'reverted') {
        await ctx.reply(
            'Approval transaction failed. Please try again with /onboard.',
        );
        return;
    }

    // Step 4: Lock transaction
    await ctx.reply(
        `*Step 2/2: Lock tokens*\nLocking ${formattedAmount} ${symbol}.\nOpen your wallet to sign the transaction.`,
        { parse_mode: 'Markdown' },
    );

    const lockTx = txBuilder.buildLock(lockManagerAddress, amount);

    let lockHash: Hex;
    try {
        lockHash = await conversation.external(() =>
            walletConnect.requestTransaction(wallet.wcSessionTopic!, lockTx),
        );
    } catch {
        await ctx.reply(
            'Lock transaction rejected or timed out. Please try again with /onboard.',
        );
        return;
    }

    await ctx.reply('Waiting for lock confirmation...');
    const lockReceipt = await conversation.external(() =>
        blockchain.waitForTransaction(chainId, lockHash),
    );

    if (lockReceipt.status === 'reverted') {
        await ctx.reply(
            'Lock transaction failed. Please try again with /onboard.',
        );
        return;
    }

    await ctx.reply(
        `Successfully locked ${formattedAmount} ${symbol}! You're now ready to participate in lock-to-vote proposals.`,
    );
};
