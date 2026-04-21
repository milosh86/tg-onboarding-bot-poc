// ============================================================================
// Token Delegation onboarding conversation.
// Mirrors useTokenDelegationOnboardingCheck: delegates voting power to self or
// another address so votes are counted in governance proposals.
// ============================================================================

import { InlineKeyboard } from 'grammy';
import { isAddress, zeroAddress } from 'viem';
import { type Network, networkToChainId } from '../contracts/index.js';
import type { Hex } from '../ports/index.js';
import type { BotConversation, ConversationContext } from '../types.js';
import { truncateAddress } from '../utils/format.js';

interface IDelegationOnboardingParams {
    tokenAddress: Hex;
    network: Network;
    decimals: number;
    symbol: string;
}

export const delegationOnboarding = async (
    conversation: BotConversation,
    ctx: ConversationContext,
    params: IDelegationOnboardingParams,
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
    const { tokenAddress } = params;

    // Step 1: Check delegation status
    const [delegate, balance] = await conversation.external(() =>
        Promise.all([
            blockchain.getDelegate(chainId, tokenAddress, userAddress),
            blockchain.getBalance(chainId, tokenAddress, userAddress),
        ]),
    );

    if (delegate !== zeroAddress && delegate !== ('0x' as Hex)) {
        await ctx.reply(
            `You've already delegated your voting power to ${truncateAddress(delegate)}.`,
        );
        return;
    }

    if (balance === 0n) {
        await ctx.reply("You don't hold any governance tokens to delegate.");
        return;
    }

    // Step 2: Choose delegation target
    await ctx.reply('Who would you like to delegate your voting power to?', {
        reply_markup: new InlineKeyboard()
            .text('Delegate to Myself', 'delegate:self')
            .row()
            .text('Enter an Address', 'delegate:other')
            .row()
            .text('Cancel', 'delegate:cancel'),
    });

    const choiceCtx = await conversation.waitForCallbackQuery(/^delegate:/);
    await choiceCtx.answerCallbackQuery();

    if (choiceCtx.callbackQuery.data === 'delegate:cancel') {
        await ctx.reply('Delegation cancelled.');
        return;
    }

    let delegatee: Hex;

    if (choiceCtx.callbackQuery.data === 'delegate:self') {
        delegatee = userAddress;
    } else {
        await ctx.reply(
            'Enter the Ethereum address or ENS name to delegate to:',
        );
        const addressMsg = await conversation.waitFor('message:text');
        const input = addressMsg.message.text.trim();

        if (!isAddress(input)) {
            // TODO: ENS resolution could be added here
            await ctx.reply(
                'Invalid Ethereum address. Please start over with /onboard.',
            );
            return;
        }
        delegatee = input as Hex;
    }

    // Step 3: Execute delegation
    const delegateeLabel =
        delegatee === userAddress ? 'yourself' : truncateAddress(delegatee);

    await ctx.reply(
        `*Delegating voting power to ${delegateeLabel}*\nOpen your wallet to sign the transaction.`,
        { parse_mode: 'Markdown' },
    );

    const delegateTx = txBuilder.buildDelegate(tokenAddress, delegatee);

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

    let txHash: Hex;
    try {
        txHash = await conversation.external(() =>
            walletConnect.requestTransaction(
                wallet.wcSessionTopic!,
                delegateTx,
                chainId,
            ),
        );
    } catch {
        await ctx.reply(
            'Transaction rejected or timed out. Please try again with /onboard.',
        );
        return;
    }

    await ctx.reply('Waiting for confirmation...');
    const receipt = await conversation.external(() =>
        blockchain.waitForTransaction(chainId, txHash),
    );

    if (receipt.status === 'reverted') {
        await ctx.reply(
            'Delegation transaction failed. Please try again with /onboard.',
        );
        return;
    }

    await ctx.reply(
        `Successfully delegated voting power to ${delegateeLabel}! Your votes will now be counted in governance proposals.`,
    );
};
