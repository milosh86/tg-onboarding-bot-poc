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

    const { persistence, blockchain, aragon } = ctx.services;

    const wallet = await persistence.getWallet(userId);
    if (!wallet) {
        await ctx.reply(
            'No wallet connected. Use /connect in a DM with me first.',
        );
        return;
    }

    const registration = await persistence.getDaoByChat(chatId);
    if (!registration) {
        await ctx.reply(
            'No DAO is linked to this group. An admin can use /register to link one.',
        );
        return;
    }

    const dao = await aragon.getDao(registration.daoId);

    const userAddress = wallet.walletAddress;
    const chainId = networkToChainId(dao.network as Network);

    const lines: string[] = [
        `*DAO Status for ${truncateAddress(userAddress)}*`,
        '',
    ];

    for (const plugin of dao.plugins) {
        // Token wrap status (if applicable)
        if (plugin.governanceTokenAddress && plugin.underlyingTokenAddress) {
            const govToken = plugin.governanceTokenAddress as Hex;
            const underlying = plugin.underlyingTokenAddress as Hex;

            const [votes, underlyingBalance] = await Promise.all([
                blockchain.getVotes(chainId, govToken, userAddress),
                blockchain.getBalance(chainId, underlying, userAddress),
            ]);

            if (votes > 0n) {
                lines.push(`\[${plugin.pluginType}\] Wrap tokens: Done`);
            } else if (underlyingBalance > 0n) {
                lines.push(
                    `\[${plugin.pluginType}\] Wrap tokens: Needed (you hold unwrapped tokens)`,
                );
            } else {
                lines.push(
                    `\[${plugin.pluginType}\] Wrap tokens: N/A (no underlying tokens)`,
                );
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
                lines.push(
                    `\[${plugin.pluginType}\] Delegate: Done (to ${delegateLabel})`,
                );
            } else {
                lines.push(`\[${plugin.pluginType}\] Delegate: Needed`);
            }
        }

        // Lock-to-vote status (if applicable)
        if (plugin.lockManagerAddress && plugin.governanceTokenAddress) {
            const lockManager = plugin.lockManagerAddress as Hex;
            const token = plugin.governanceTokenAddress as Hex;

            const [lockedBalance, tokenBalance] = await Promise.all([
                blockchain.getLockedBalance(chainId, lockManager, userAddress),
                blockchain.getBalance(chainId, token, userAddress),
            ]);

            if (lockedBalance > 0n) {
                lines.push(`\[${plugin.pluginType}\] Lock tokens: Done`);
            } else if (tokenBalance > 0n) {
                lines.push(
                    `\[${plugin.pluginType}\] Lock tokens: Needed (you hold unlocked tokens)`,
                );
            } else {
                lines.push(
                    `\[${plugin.pluginType}\] Lock tokens: N/A (no tokens to lock)`,
                );
            }
        }
    }

    if (lines.length === 2) {
        lines.push('No onboarding actions available for this DAO type.');
    }

    lines.push('', 'Use /onboard to start any pending onboarding steps.');

    await ctx.reply(lines.join('\n'), { parse_mode: 'Markdown' });
};
