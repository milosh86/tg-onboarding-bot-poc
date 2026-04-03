// ============================================================================
// Token Wrap onboarding conversation.
// Mirrors useTokenLockAndWrapOnboardingCheck: wraps underlying tokens into
// governance tokens to grant voting power.
// ============================================================================

import { InlineKeyboard } from 'grammy';
import { parseUnits, zeroAddress } from 'viem';
import { type Network, networkToChainId } from '../contracts/index.js';
import type { Hex } from '../ports/index.js';
import type { BotConversation, ConversationContext } from '../types.js';
import { formatUnits } from '../utils/format.js';
import { delegationOnboarding } from './delegationOnboarding.js';

interface IWrapOnboardingParams {
    governanceTokenAddress: Hex;
    underlyingTokenAddress: Hex;
    network: Network;
    decimals: number;
    symbol: string;
}

export const wrapOnboarding = async (
    conversation: BotConversation,
    ctx: ConversationContext,
    params: IWrapOnboardingParams,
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
    const { governanceTokenAddress, underlyingTokenAddress, decimals, symbol } =
        params;

    // Step 1: Check eligibility
    const [votes, balance] = await conversation.external(() =>
        Promise.all([
            blockchain.getVotes(chainId, governanceTokenAddress, userAddress),
            blockchain.getBalance(chainId, underlyingTokenAddress, userAddress),
        ]),
    );

    if (votes > 0n) {
        await ctx.reply('You already have voting power! No wrapping needed.');
        return;
    }

    if (balance === 0n) {
        await ctx.reply(`You don't hold any ${symbol} tokens to wrap.`);
        return;
    }

    const formattedBalance = formatUnits(balance, decimals);

    // Step 2: Ask amount
    await ctx.reply(
        `You hold *${formattedBalance} ${symbol}*. How much would you like to wrap?`,
        {
            parse_mode: 'Markdown',
            reply_markup: new InlineKeyboard()
                .text(`Wrap All (${formattedBalance})`, 'wrap:all')
                .row()
                .text('Custom Amount', 'wrap:custom')
                .row()
                .text('Cancel', 'wrap:cancel'),
        },
    );

    const amountCtx = await conversation.waitForCallbackQuery(/^wrap:/);
    await amountCtx.answerCallbackQuery();

    if (amountCtx.match === 'wrap:cancel') {
        await ctx.reply('Wrapping cancelled.');
        return;
    }

    let amount: bigint;

    if (amountCtx.match === 'wrap:all') {
        amount = balance;
    } else {
        await ctx.reply(`Enter the amount of ${symbol} to wrap:`);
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
        `*Step 1/2: Approve tokens*\nApproving ${formattedAmount} ${symbol} for wrapping.\nOpen your wallet to sign the transaction.`,
        { parse_mode: 'Markdown' },
    );

    const approveTx = txBuilder.buildApprove(
        underlyingTokenAddress,
        governanceTokenAddress,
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
                .text('Retry', 'wrap_retry:approve')
                .text('Cancel', 'wrap_retry:cancel'),
        });
        const retry = await conversation.waitForCallbackQuery(/^wrap_retry:/);
        await retry.answerCallbackQuery();
        if (retry.match === 'wrap_retry:cancel') {
            return;
        }
        // Simplified retry — restart the conversation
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

    // Step 4: Wrap transaction
    await ctx.reply(
        `*Step 2/2: Wrap tokens*\nWrapping ${formattedAmount} ${symbol}.\nOpen your wallet to sign the transaction.`,
        { parse_mode: 'Markdown' },
    );

    const wrapTx = txBuilder.buildWrap(
        governanceTokenAddress,
        userAddress,
        amount,
    );

    let wrapHash: Hex;
    try {
        wrapHash = await conversation.external(() =>
            walletConnect.requestTransaction(wallet.wcSessionTopic!, wrapTx),
        );
    } catch {
        await ctx.reply(
            'Wrap transaction rejected or timed out. Please try again with /onboard.',
        );
        return;
    }

    await ctx.reply('Waiting for wrap confirmation...');
    const wrapReceipt = await conversation.external(() =>
        blockchain.waitForTransaction(chainId, wrapHash),
    );

    if (wrapReceipt.status === 'reverted') {
        await ctx.reply(
            'Wrap transaction failed. Please try again with /onboard.',
        );
        return;
    }

    await ctx.reply(
        `Successfully wrapped ${formattedAmount} ${symbol}! You now have voting power.`,
    );

    // Chain to delegation if needed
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

        if (chainCtx.match === 'chain:delegate') {
            await delegationOnboarding(conversation, ctx, {
                tokenAddress: governanceTokenAddress,
                network: params.network,
                decimals,
                symbol,
            });
        }
    }
};
