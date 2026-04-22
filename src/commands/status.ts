// ============================================================================
// /status command — Show onboarding status for the user in the active DAO.
// ============================================================================

import { zeroAddress } from 'viem';
import { type Network, networkToChainId } from '../contracts/index.js';
import type { Hex } from '../ports/index.js';
import type { BotContext } from '../types.js';
import { getActiveDao } from '../utils/activeDao.js';
import { truncateAddress } from '../utils/format.js';

export const statusCommand = async (ctx: BotContext): Promise<void> => {
    const userId = ctx.from?.id;
    if (!userId) return;

    const { persistence, blockchain } = ctx.services;

    const wallet = await persistence.getWallet(userId);
    if (!wallet) {
        await ctx.reply('No wallet connected. Use /connect first.');
        return;
    }

    const dao = await getActiveDao(ctx);
    if (!dao) return;

    const userAddress = wallet.walletAddress;
    const chainId = networkToChainId(dao.network as Network);

    const lines: string[] = [
        `*[${dao.name}] Status for ${truncateAddress(userAddress)}*`,
        '',
    ];

    for (const plugin of dao.plugins.filter((p) => p.isSupported)) {
        if (!plugin.governanceTokenAddress) continue;

        const govToken = plugin.governanceTokenAddress as Hex;

        if (plugin.votingEscrowAddress && plugin.underlyingTokenAddress) {
            const underlying = plugin.underlyingTokenAddress as Hex;

            const [votes, underlyingBalance] = await Promise.all([
                blockchain.getVotes(chainId, govToken, userAddress),
                blockchain.getBalance(chainId, underlying, userAddress),
            ]);

            if (votes > 0n) {
                lines.push(`\\[${plugin.pluginType}\\] Lock tokens: Done`);
            } else if (underlyingBalance > 0n) {
                lines.push(
                    `\\[${plugin.pluginType}\\] Lock tokens: Needed (you hold unlocked tokens)`,
                );
            } else {
                lines.push(
                    `\\[${plugin.pluginType}\\] Lock tokens: N/A (no tokens to lock)`,
                );
            }
        }

        const delegate = await blockchain.getDelegate(chainId, govToken, userAddress);
        if (delegate !== zeroAddress && delegate !== ('0x' as Hex)) {
            const delegateLabel =
                delegate === userAddress ? 'yourself' : truncateAddress(delegate);
            lines.push(
                `\\[${plugin.pluginType}\\] Delegate: Done (to ${delegateLabel})`,
            );
        } else {
            lines.push(`\\[${plugin.pluginType}\\] Delegate: Needed`);
        }
    }

    if (lines.length === 2) {
        lines.push('No onboarding actions available for this DAO type.');
    }

    lines.push('', 'Use /onboard to start any pending onboarding steps.');

    await ctx.reply(lines.join('\n'), { parse_mode: 'Markdown' });
};
