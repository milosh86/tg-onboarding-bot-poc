// ============================================================================
// Escrow Lock onboarding conversation.
// Locks underlying tokens in a voting escrow via createLock(), then optionally
// chains to delegation. Used for both gauge voter and token voting with
// votingEscrow plugin types.
// ============================================================================

import { InlineKeyboard } from 'grammy';
import { parseUnits, zeroAddress } from 'viem';
import { type Network, networkToChainId } from '../contracts/index.js';
import type { Hex } from '../ports/index.js';
import type { BotConversation, ConversationContext } from '../types.js';
import { formatUnits } from '../utils/format.js';
import { delegationOnboarding } from './delegationOnboarding.js';

interface IEscrowLockOnboardingParams {
    underlyingTokenAddress: Hex;
    governanceTokenAddress: Hex;
    votingEscrowAddress: Hex;
    network: Network;
    decimals: number;
    symbol: string;
}

export const escrowLockOnboarding = async (
    conversation: BotConversation,
    ctx: ConversationContext,
    params: IEscrowLockOnboardingParams,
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
    const {
        underlyingTokenAddress,
        governanceTokenAddress,
        votingEscrowAddress,
        decimals,
        symbol,
    } = params;

    // Step 1: Check underlying token balance
    const balance = await conversation.external(() =>
        blockchain.getBalance(chainId, underlyingTokenAddress, userAddress),
    );

    if (balance === 0n) {
        await ctx.reply(`You don't hold any ${symbol} tokens to lock.`);
        return;
    }

    const formattedBalance = formatUnits(balance, decimals);

    // Step 2: Ask amount
    await ctx.reply(
        `You hold *${formattedBalance} ${symbol}*. How much would you like to lock?`,
        {
            parse_mode: 'Markdown',
            reply_markup: new InlineKeyboard()
                .text(`Lock All (${formattedBalance})`, 'escrow_lock:all')
                .row()
                .text('Custom Amount', 'escrow_lock:custom')
                .row()
                .text('Cancel', 'escrow_lock:cancel'),
        },
    );

    const amountCtx =
        await conversation.waitForCallbackQuery(/^escrow_lock:/);
    await amountCtx.answerCallbackQuery();

    if (amountCtx.callbackQuery.data === 'escrow_lock:cancel') {
        await ctx.reply('Locking cancelled.');
        return;
    }

    let amount: bigint;

    if (amountCtx.callbackQuery.data === 'escrow_lock:all') {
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

    // Step 3: Check allowance and approve if needed
    const allowance = await conversation.external(() =>
        blockchain.getAllowance(
            chainId,
            underlyingTokenAddress,
            userAddress,
            votingEscrowAddress,
        ),
    );

    const needsApproval = allowance < amount;

    // Switch to the DAO's network before any transaction
    try {
        await conversation.external(() =>
            walletConnect.switchChain(wallet.wcSessionTopic!, chainId),
        );
    } catch {
        await ctx.reply(
            'Network switch rejected or timed out. Please try again with /onboard.',
        );
        return;
    }

    if (needsApproval) {
        await ctx.reply(
            `*Step 1/2: Approve tokens*\nApproving ${formattedAmount} ${symbol} for locking.\nOpen your wallet to sign the transaction.`,
            { parse_mode: 'Markdown' },
        );

        const approveTx = txBuilder.buildApprove(
            underlyingTokenAddress,
            votingEscrowAddress,
            amount,
        );

        let approveHash: Hex;
        try {
            approveHash = await conversation.external(() =>
                walletConnect.requestTransaction(
                    wallet.wcSessionTopic!,
                    approveTx,
                    chainId,
                ),
            );
        } catch {
            await ctx.reply('Transaction rejected or timed out.', {
                reply_markup: new InlineKeyboard()
                    .text('Retry', 'escrow_retry:approve')
                    .text('Cancel', 'escrow_retry:cancel'),
            });
            const retry =
                await conversation.waitForCallbackQuery(/^escrow_retry:/);
            await retry.answerCallbackQuery();
            if (retry.callbackQuery.data === 'escrow_retry:cancel') {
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
    }

    // Step 4: Create lock transaction
    const lockStepLabel = needsApproval ? 'Step 2/2: Lock' : 'Locking';
    await ctx.reply(
        `*${lockStepLabel} tokens*\nLocking ${formattedAmount} ${symbol}.\nOpen your wallet to sign the transaction.`,
        { parse_mode: 'Markdown' },
    );

    const lockTx = txBuilder.buildCreateLock(votingEscrowAddress, amount);

    let lockHash: Hex;
    try {
        lockHash = await conversation.external(() =>
            walletConnect.requestTransaction(wallet.wcSessionTopic!, lockTx, chainId),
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
        `Successfully locked ${formattedAmount} ${symbol}! You now have voting power.`,
    );

    // Step 5: Chain to delegation if needed
    const delegate = await conversation.external(() =>
        blockchain.getDelegate(chainId, governanceTokenAddress, userAddress),
    );

    if (delegate === zeroAddress || delegate === ('0x' as Hex)) {
        await ctx.reply(
            "You haven't delegated your voting power yet. Would you like to delegate now?",
            {
                reply_markup: new InlineKeyboard()
                    .text('Yes, Delegate', 'chain:delegate')
                    .text('Skip', 'chain:skip'),
            },
        );

        const chainCtx = await conversation.waitForCallbackQuery(/^chain:/);
        await chainCtx.answerCallbackQuery();

        if (chainCtx.callbackQuery.data === 'chain:delegate') {
            await delegationOnboarding(conversation, ctx, {
                tokenAddress: governanceTokenAddress,
                network: params.network,
                decimals,
                symbol,
            });
        }
    }
};
