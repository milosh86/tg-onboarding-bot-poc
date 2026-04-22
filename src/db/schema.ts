// ============================================================================
// Drizzle ORM schema — PostgreSQL tables for DAO registrations and wallets.
// ============================================================================

import {
    bigint,
    boolean,
    pgTable,
    text,
    timestamp,
    unique,
    uuid,
} from 'drizzle-orm/pg-core';

export const userDaos = pgTable(
    'user_daos',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        tgUserId: bigint('tg_user_id', { mode: 'number' }).notNull(),
        daoId: text('dao_id').notNull(),
        notificationsEnabled: boolean('notifications_enabled').default(false).notNull(),
        addedAt: timestamp('added_at', { withTimezone: true }).defaultNow(),
    },
    (table) => [unique('user_dao_unique').on(table.tgUserId, table.daoId)],
);

export const userWallets = pgTable(
    'user_wallets',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        tgUserId: bigint('tg_user_id', { mode: 'number' }).notNull(),
        walletAddress: text('wallet_address').notNull(),
        wcSessionTopicEncrypted: text('wc_session_topic_encrypted'),
        wcSessionExpiry: timestamp('wc_session_expiry', { withTimezone: true }),
        isPrimary: boolean('is_primary').default(false),
        createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    },
    (table) => [
        unique('user_wallet_unique').on(table.tgUserId, table.walletAddress),
    ],
);
