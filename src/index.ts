// ============================================================================
// Entry point — initializes all adapters and starts the bot.
// ============================================================================

import IoRedis from 'ioredis';
import pino from 'pino';
import {
    AragonBackendClient,
    DrizzlePersistenceStore,
    GrammyTelegramSender,
    InMemoryPersistenceStore,
    ViemBlockchainReader,
    WcSignClientManager,
} from './adapters';
import { createBot } from './bot.js';
import { config } from './config.js';
import { ViemTransactionBuilder } from './contracts';
import { createDb } from './db';
import { createProposalDetailsCallback } from './notifications/proposalDetailsCallback.js';
import { ProposalNotifier } from './notifications/proposalNotifier.js';
import type { IServices, ISessionData } from './types.js';
import { MemorySessionStorage } from 'grammy';
import { RedisAdapter } from '@grammyjs/storage-redis';

const logger = pino({ name: 'aragon-bot' });

const main = async (): Promise<void> => {
    logger.info('Starting Aragon DAO Bot...');

    const useInMemory = config.storage.useInMemory();
    if (useInMemory) {
        logger.warn(
            'USE_IN_MEMORY=true — using in-memory storage (data will not persist across restarts)',
        );
    }

    // Initialize adapters
    const blockchain = new ViemBlockchainReader();
    const txBuilder = new ViemTransactionBuilder();
    const aragon = new AragonBackendClient(config.aragon.apiUrl());

    const persistence = useInMemory
        ? new InMemoryPersistenceStore()
        : new DrizzlePersistenceStore(createDb(), config.encryption.key());

    const sessionStorage = useInMemory
        ? new MemorySessionStorage<ISessionData>()
        : new RedisAdapter<ISessionData>({ instance: new IoRedis(config.redis.url()) });

    const walletConnect = new WcSignClientManager(
        config.walletConnect.projectId(),
    );
    await walletConnect.init();

    // Handle WC session expiry
    walletConnect.onSessionExpired((topic) => {
        logger.warn({ topic }, 'WalletConnect session expired');
    });

    const services: IServices = {
        blockchain,
        walletConnect,
        aragon,
        txBuilder,
        persistence,
    };

    // Create and start bot
    const bot = createBot(config.telegram.botToken(), sessionStorage, services);

    // Set bot commands menu
    await bot.api.setMyCommands([
        { command: 'start', description: 'Welcome message and help' },
        { command: 'dao', description: 'View and switch tracked DAOs' },
        { command: 'connect', description: 'Connect your wallet' },
        { command: 'disconnect', description: 'Disconnect your wallet' },
        { command: 'onboard', description: 'Start DAO onboarding' },
        { command: 'status', description: 'Check onboarding status' },
        { command: 'proposals', description: 'View active proposals' },
        { command: 'undelegate', description: 'Remove your voting power delegation' },
    ]);

    const notifier = new ProposalNotifier(
        aragon,
        persistence,
        new GrammyTelegramSender(bot.api),
        logger.child({ module: 'notifier' }),
        config.notifications.pollIntervalMs(),
    );
    bot.callbackQuery(/^pd:/, createProposalDetailsCallback(notifier));
    notifier.start();

    const shutdown = (signal: string) => {
        logger.info({ signal }, 'Shutdown requested');
        notifier.stop();
        bot.stop().catch((err) => logger.error({ err }, 'bot.stop failed'));
    };
    process.once('SIGINT', () => shutdown('SIGINT'));
    process.once('SIGTERM', () => shutdown('SIGTERM'));

    logger.info('Bot is starting polling...');
    bot.start({
        onStart: () => logger.info('Bot started successfully'),
    });
};

main().catch((error) => {
    logger.fatal(error, 'Fatal error');
    process.exit(1);
});
