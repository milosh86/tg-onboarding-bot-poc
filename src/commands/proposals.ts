// ============================================================================
// /proposals command — List active proposals for the linked DAO.
// ============================================================================

import { InlineKeyboard } from 'grammy';
import type { BotContext } from '../types.js';

export const proposalsCommand = async (ctx: BotContext): Promise<void> => {
    const chatId = ctx.chat?.id;
    if (!chatId) {
        return;
    }

    const { persistence, aragon } = ctx.services;

    const registration = await persistence.getDaoByChat(chatId);
    if (!registration) {
        await ctx.reply(
            'No DAO is linked to this group. An admin can use /register to link one.',
        );
        return;
    }

    try {
        const [dao, proposals] = await Promise.all([
            aragon.getDao(registration.daoId),
            aragon.getProposals(registration.daoId, { limit: 5 }),
        ]);

        if (proposals.length === 0) {
            await ctx.reply('No active proposals found.');
            return;
        }

        const lines = ['*Active Proposals*', ''];

        for (const proposal of proposals) {
            const statusEmoji =
                proposal.status === 'active'
                    ? '🟢'
                    : proposal.status === 'pending'
                      ? '🟡'
                      : '⚪';

            lines.push(`${statusEmoji} *${proposal.title}*`);
            lines.push(`Status: ${proposal.status}`);

            if (proposal.endDate) {
                const endDate = new Date(proposal.endDate);
                lines.push(`Ends: ${endDate.toLocaleDateString()}`);
            }

            lines.push('');
        }

        const appUrl = `https://app.aragon.org/dao/${dao.network}/${dao.address}/governance/proposals`;

        await ctx.reply(lines.join('\n'), {
            parse_mode: 'Markdown',
            reply_markup: new InlineKeyboard().url('View All in App', appUrl),
        });
    } catch {
        await ctx.reply('Failed to fetch proposals. Please try again later.');
    }
};
