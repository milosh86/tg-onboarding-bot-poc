// ============================================================================
// Grammy bot setup — wires middleware, conversations, and command handlers.
// ============================================================================

import { conversations, createConversation } from '@grammyjs/conversations';
import { Bot, type StorageAdapter, session } from 'grammy';
import pino from 'pino';
import {
    daoCommand,
    daoSwitchCallback,
    disconnectCommand,
    notificationsToggleCallback,
    onboardConversation,
    proposalsCommand,
    startCommand,
    statusCommand,
} from './commands';
import { connectWalletConversation, undelegateConversation } from './conversations';
import type { BotContext, ConversationContext, IServices, ISessionData } from './types.js';
import { containsSeedPhrase } from './utils';

const logger = pino({ name: 'aragon-bot' });

export const createBot = (
    token: string,
    sessionStorage: StorageAdapter<ISessionData>,
    services: IServices,
): Bot<BotContext> => {
    const bot = new Bot<BotContext>(token);

    // --- Middleware: inject services into context ---
    bot.use((ctx, next) => {
        ctx.services = services;
        return next();
    });

    // --- Middleware: seed phrase detection ---
    bot.on('message:text', (ctx, next) => {
        if (containsSeedPhrase(ctx.message.text)) {
            ctx.deleteMessage().catch(() => undefined);
            ctx.reply(
                'Your message was deleted because it appeared to contain a seed phrase. Never share your seed phrase with anyone!',
            ).catch(() => undefined);
            return;
        }
        return next();
    });

    // --- Session middleware ---
    bot.use(
        session({
            initial: (): ISessionData => ({}),
            storage: sessionStorage,
        }),
    );

    // --- Conversations middleware ---
    bot.use(conversations());

    const injectServices = (ctx: ConversationContext, next: () => Promise<void>) => {
        ctx.services = services;
        return next();
    };

    bot.use(createConversation(connectWalletConversation, {
        id: 'connectWallet',
        plugins: [injectServices],
    }));
    bot.use(createConversation(onboardConversation, {
        id: 'onboard',
        plugins: [injectServices],
    }));
    bot.use(createConversation(undelegateConversation, {
        id: 'undelegate',
        plugins: [injectServices],
    }));

    // --- Command handlers ---
    bot.command('start', startCommand);
    bot.command('connect', (ctx) => ctx.conversation.enter('connectWallet'));
    bot.command('disconnect', disconnectCommand);
    bot.command('onboard', (ctx) => ctx.conversation.enter('onboard'));
    bot.command('undelegate', (ctx) => ctx.conversation.enter('undelegate'));
    bot.command('status', statusCommand);
    bot.command('proposals', proposalsCommand);
    bot.command('dao', daoCommand);

    // --- Callback query handlers ---
    bot.callbackQuery(/^d:/, daoSwitchCallback);
    bot.callbackQuery(/^n:/, notificationsToggleCallback);

    // --- Error handler ---
    bot.catch((err) => {
        logger.error(err.error, 'Bot error');
    });

    return bot;
};
