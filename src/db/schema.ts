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

export const daoRegistrations = pgTable(
    'dao_registrations',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        daoId: text('dao_id').notNull(),
        tgChatId: bigint('tg_chat_id', { mode: 'number' }).notNull(),
        adminTgUserId: bigint('admin_tg_user_id', { mode: 'number' }).notNull(),
        createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    },
    (table) => [unique('dao_chat_unique').on(table.daoId, table.tgChatId)],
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
