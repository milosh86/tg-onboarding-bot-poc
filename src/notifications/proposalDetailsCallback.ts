// ============================================================================
// Callback handler for the "See details" button attached to proposal
// notifications. The button's callback_data carries a short token; the full
// description is looked up from the notifier's in-memory cache.
// ============================================================================

import type { BotContext } from '../types.js';
import type { ProposalNotifier } from './proposalNotifier.js';

const STALE_MESSAGE =
    'Details are no longer available — open the proposal to view it.';

// <p> isn't supported by Telegram's HTML parser; everything else in our
// descriptions (strong, i, a) is, so we just flatten paragraphs to blank lines.
const paragraphsToNewlines = (html: string): string =>
    html
        .replace(/<p\b[^>]*>/gi, '')
        .replace(/<\/p\s*>/gi, '\n\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

export const createProposalDetailsCallback =
    (notifier: ProposalNotifier) =>
    async (ctx: BotContext): Promise<void> => {
        const data = ctx.callbackQuery?.data ?? '';
        const token = data.slice('pd:'.length);
        const description = token ? notifier.getDescription(token) : undefined;

        if (!description) {
            await ctx.answerCallbackQuery(STALE_MESSAGE);
            return;
        }

        await ctx.answerCallbackQuery();
        await ctx.reply(paragraphsToNewlines(description), {
            parse_mode: 'HTML',
            link_preview_options: { is_disabled: true },
            reply_parameters: ctx.callbackQuery?.message
                ? { message_id: ctx.callbackQuery.message.message_id }
                : undefined,
        });
    };
