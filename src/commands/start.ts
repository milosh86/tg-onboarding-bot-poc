// ============================================================================
// /start command — Welcome message and available commands.
// ============================================================================

import type { BotContext } from '../types.js';

export const startCommand = async (ctx: BotContext): Promise<void> => {
    const name = ctx.from?.first_name ?? 'there';

    await ctx.reply(
        [
            `Hey ${name}! I'm the Aragon DAO Bot.`,
            '',
            'I help you participate in DAO governance directly from Telegram.',
            '',
            '*Available commands:*',
            '/connect — Connect your wallet',
            '/disconnect — Disconnect your wallet',
            '/onboard — Start onboarding for this DAO',
            '/status — Check your onboarding status',
            '/proposals — View active proposals',
            '/undelegate — Undelegate voting power from your wallet',
            '/register — Link a DAO to this group (admin)',
            '/unregister — Unlink a DAO from this group (admin)',
            '',
            'Start by connecting your wallet with /connect in a DM with me.',
        ].join('\n'),
        { parse_mode: 'Markdown' },
    );
};
