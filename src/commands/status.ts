// ============================================================================
// /status command — Show onboarding status for the user in this DAO.
// ============================================================================

import { zeroAddress } from 'viem';
import { type Network, networkToChainId } from '../contracts/index.js';
import type { Hex } from '../ports/index.js';
import type { BotContext } from '../types.js';
import { truncateAddress } from '../utils/format.js';

export const statusCommand = async (ctx: BotContext): Promise<void> => {
    const userId = ctx.from?.id;
    const chatId = ctx.chat?.id;
    if (!userId || !chatId) {
        return;
    }

    const { persistence, blockchain } = ctx.services;

    const wallet = await persistence.getWallet(userId);
    if (!wallet) {
        await ctx.reply(
            'No wallet connected. Use /connect in a DM with me first.',
        );
        return;
    }

    const dao = await persistence.getDaoByChat(chatId);
    if (!dao) {
        await ctx.reply(
            'No DAO is linked to this group. An admin can use /register to link one.',
        );
        return;
    }

    const userAddress = wallet.walletAddress;
    const chainId = networkToChainId(dao.network as Network);

    const lines: string[] = [
        `*DAO Status for ${truncateAddress(userAddress)}*`,
        '',
    ];

    // Token wrap status (if applicable)
    if (dao.governanceTokenAddress && dao.underlyingTokenAddress) {
        const govToken = dao.governanceTokenAddress as Hex;
        const underlying = dao.underlyingTokenAddress as Hex;

        const [votes, underlyingBalance] = await Promise.all([
            blockchain.getVotes(chainId, govToken, userAddress),
            blockchain.getBalance(chainId, underlying, userAddress),
        ]);

        if (votes > 0n) {
            lines.push('Wrap tokens: Done');
        } else if (underlyingBalance > 0n) {
            lines.push('Wrap tokens: Needed (you hold unwrapped tokens)');
        } else {
            lines.push('Wrap tokens: N/A (no underlying tokens)');
        }

        // Delegation status
        const delegate = await blockchain.getDelegate(
            chainId,
            govToken,
            userAddress,
        );
        if (delegate !== zeroAddress) {
            const delegateLabel =
                delegate === userAddress
                    ? 'yourself'
                    : truncateAddress(delegate);
            lines.push(`Delegate: Done (to ${delegateLabel})`);
        } else {
            lines.push('Delegate: Needed');
        }
    }

    // Lock-to-vote status (if applicable)
    if (dao.lockManagerAddress && dao.governanceTokenAddress) {
        const lockManager = dao.lockManagerAddress as Hex;
        const token = dao.governanceTokenAddress as Hex;

        const [lockedBalance, tokenBalance] = await Promise.all([
            blockchain.getLockedBalance(chainId, lockManager, userAddress),
            blockchain.getBalance(chainId, token, userAddress),
        ]);

        if (lockedBalance > 0n) {
            lines.push('Lock tokens: Done');
        } else if (tokenBalance > 0n) {
            lines.push('Lock tokens: Needed (you hold unlocked tokens)');
        } else {
            lines.push('Lock tokens: N/A (no tokens to lock)');
        }
    }

    if (lines.length === 2) {
        lines.push('No onboarding actions available for this DAO type.');
    }

    lines.push('', 'Use /onboard to start any pending onboarding steps.');

    await ctx.reply(lines.join('\n'), { parse_mode: 'Markdown' });
};
