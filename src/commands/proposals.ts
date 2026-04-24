// ============================================================================
// /proposals command — List active proposals for the active DAO.
// ============================================================================

import { InlineKeyboard } from 'grammy';
import pino from 'pino';
import type { BotContext } from '../types.js';
import { getActiveDao } from '../utils/activeDao.js';

const logger = pino({ name: 'proposals' });

function proposalStatus(startDate: number, endDate: number): 'pending' | 'active' | 'ended' {
    const nowSecs = Date.now() / 1000;
    if (nowSecs < startDate) return 'pending';
    if (nowSecs > endDate) return 'ended';
    return 'active';
}

export const proposalsCommand = async (ctx: BotContext): Promise<void> => {
    const { aragon } = ctx.services;

    const dao = await getActiveDao(ctx);
    if (!dao) return;

    const activeDaoId = ctx.session.activeDaoId!;

    try {
        const proposals = await aragon.getProposals(activeDaoId, {page: 1, limit: 5});

        if (proposals.length === 0) {
            await ctx.reply(`*[${dao.name}]* No active proposals found.`, {
                parse_mode: 'Markdown',
            });
            return;
        }

        const lines = [`*[${dao.name}] Active Proposals*`, ''];

        for (const proposal of proposals) {
            const status = proposalStatus(proposal.startDate, proposal.endDate);
            const statusEmoji = status === 'active' ? '🟢' : status === 'pending' ? '🟡' : '⚪';
            const endDate = new Date(proposal.endDate * 1000);

            lines.push(`${statusEmoji} *${proposal.title}*`);
            lines.push(`Status: ${status}`);
            lines.push(`Ends: ${endDate.toLocaleDateString()}`);
            lines.push('');
        }

        const appUrl = `https://app.aragon.org/dao/${dao.network}/${dao.address}/proposals`;

        await ctx.reply(lines.join('\n'), {
            parse_mode: 'Markdown',
            reply_markup: new InlineKeyboard().url('View All in App', appUrl),
        });
    } catch (err) {
        logger.error(err, 'Failed to fetch proposals for %s', activeDaoId);
        await ctx.reply('Failed to fetch proposals. Please try again later.');
    }
};
