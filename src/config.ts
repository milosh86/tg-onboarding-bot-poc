// ============================================================================
// Environment configuration — all env vars centralized here.
// ============================================================================

const requireEnv = (key: string): string => {
    const value = process.env[key];
    if (!value) {
        throw new Error(`Missing required env var: ${key}`);
    }
    return value;
};

export const config = {
    telegram: {
        botToken: () => requireEnv('TELEGRAM_BOT_TOKEN'),
    },
    walletConnect: {
        projectId: () => requireEnv('WALLETCONNECT_PROJECT_ID'),
    },
    database: {
        url: () => requireEnv('DATABASE_URL'),
    },
    redis: {
        url: () => process.env['REDIS_URL'] ?? 'redis://localhost:6379',
    },
    aragon: {
        apiUrl: () => process.env['ARAGON_API_URL'] ?? 'https://api.aragon.org',
    },
    encryption: {
        key: () => requireEnv('ENCRYPTION_KEY'),
    },
    rpc: {
        alchemyApiKey: () => process.env['ALCHEMY_API_KEY'] ?? '',
    },
    storage: {
        useInMemory: () => process.env['USE_IN_MEMORY'] === 'true',
    },
    notifications: {
        pollIntervalMs: () =>
            Number(process.env['PROPOSAL_POLL_INTERVAL_MS'] ?? 6000),
    },
    env: () => process.env['NODE_ENV'] ?? 'development',
} as const;
