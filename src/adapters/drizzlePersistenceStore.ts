// ============================================================================
// Drizzle-based persistence store adapter.
// Handles user DAO tracking and wallet connections in PostgreSQL.
// ============================================================================

import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { daoProposalState, userDaos, userWallets } from '../db/schema.js';
import type {
    Hex,
    IPersistenceStore,
    IUserDao,
    IUserWallet,
} from '../ports/index.js';
import { decrypt, encrypt } from '../utils/encryption.js';

export class DrizzlePersistenceStore implements IPersistenceStore {
    private db: Db;
    private encryptionKey: string;

    constructor(db: Db, encryptionKey: string) {
        this.db = db;
        this.encryptionKey = encryptionKey;
    }

    async addUserDao(tgUserId: number, daoId: string): Promise<void> {
        await this.db
            .insert(userDaos)
            .values({ tgUserId, daoId })
            .onConflictDoNothing();
    }

    async getUserDaos(tgUserId: number): Promise<IUserDao[]> {
        const rows = await this.db
            .select()
            .from(userDaos)
            .where(eq(userDaos.tgUserId, tgUserId));

        return rows.map((row) => ({
            tgUserId: row.tgUserId,
            daoId: row.daoId,
            notificationsEnabled: row.notificationsEnabled,
            addedAt: row.addedAt ?? undefined,
        }));
    }

    async getUserDao(tgUserId: number, daoId: string): Promise<IUserDao | null> {
        const rows = await this.db
            .select()
            .from(userDaos)
            .where(and(eq(userDaos.tgUserId, tgUserId), eq(userDaos.daoId, daoId)))
            .limit(1);

        const row = rows[0];
        if (!row) return null;

        return {
            tgUserId: row.tgUserId,
            daoId: row.daoId,
            notificationsEnabled: row.notificationsEnabled,
            addedAt: row.addedAt ?? undefined,
        };
    }

    async removeUserDao(tgUserId: number, daoId: string): Promise<void> {
        await this.db
            .delete(userDaos)
            .where(and(eq(userDaos.tgUserId, tgUserId), eq(userDaos.daoId, daoId)));
    }

    async setNotificationsEnabled(
        tgUserId: number,
        daoId: string,
        enabled: boolean,
    ): Promise<void> {
        await this.db
            .update(userDaos)
            .set({ notificationsEnabled: enabled })
            .where(and(eq(userDaos.tgUserId, tgUserId), eq(userDaos.daoId, daoId)));
    }

    async getDaoIdsWithSubscribers(): Promise<string[]> {
        const rows = await this.db
            .selectDistinct({ daoId: userDaos.daoId })
            .from(userDaos)
            .where(eq(userDaos.notificationsEnabled, true));
        return rows.map((r) => r.daoId);
    }

    async getSubscribers(daoId: string): Promise<number[]> {
        const rows = await this.db
            .select({ tgUserId: userDaos.tgUserId })
            .from(userDaos)
            .where(
                and(
                    eq(userDaos.daoId, daoId),
                    eq(userDaos.notificationsEnabled, true),
                ),
            );
        return rows.map((r) => r.tgUserId);
    }

    async getSeenProposalIds(daoId: string): Promise<string[]> {
        const rows = await this.db
            .select({ ids: daoProposalState.seenProposalIds })
            .from(daoProposalState)
            .where(eq(daoProposalState.daoId, daoId))
            .limit(1);
        return rows[0]?.ids ?? [];
    }

    async setSeenProposalIds(daoId: string, ids: string[]): Promise<void> {
        await this.db
            .insert(daoProposalState)
            .values({ daoId, seenProposalIds: ids, lastPolledAt: new Date() })
            .onConflictDoUpdate({
                target: daoProposalState.daoId,
                set: { seenProposalIds: ids, lastPolledAt: sql`now()` },
            });
    }

    async linkWallet(
        tgUserId: number,
        address: Hex,
        sessionTopic: string,
        sessionExpiry: Date,
    ): Promise<void> {
        const encryptedTopic = encrypt(sessionTopic, this.encryptionKey);

        await this.db
            .insert(userWallets)
            .values({
                tgUserId,
                walletAddress: address,
                wcSessionTopicEncrypted: encryptedTopic,
                wcSessionExpiry: sessionExpiry,
                isPrimary: true,
            })
            .onConflictDoUpdate({
                target: [userWallets.tgUserId, userWallets.walletAddress],
                set: {
                    wcSessionTopicEncrypted: encryptedTopic,
                    wcSessionExpiry: sessionExpiry,
                    isPrimary: true,
                },
            });
    }

    async getWallet(tgUserId: number): Promise<IUserWallet | null> {
        const rows = await this.db
            .select()
            .from(userWallets)
            .where(eq(userWallets.tgUserId, tgUserId))
            .limit(1);

        const row = rows[0];
        if (!row) return null;

        const wcSessionTopic = row.wcSessionTopicEncrypted
            ? decrypt(row.wcSessionTopicEncrypted, this.encryptionKey)
            : undefined;

        return {
            tgUserId: row.tgUserId,
            walletAddress: row.walletAddress as Hex,
            wcSessionTopic,
            wcSessionExpiry: row.wcSessionExpiry ?? undefined,
            isPrimary: row.isPrimary ?? false,
        };
    }

    async unlinkWallet(tgUserId: number): Promise<void> {
        await this.db
            .delete(userWallets)
            .where(eq(userWallets.tgUserId, tgUserId));
    }

    async updateSessionTopic(
        tgUserId: number,
        sessionTopic: string,
        sessionExpiry: Date,
    ): Promise<void> {
        const encryptedTopic = encrypt(sessionTopic, this.encryptionKey);

        await this.db
            .update(userWallets)
            .set({
                wcSessionTopicEncrypted: encryptedTopic,
                wcSessionExpiry: sessionExpiry,
            })
            .where(eq(userWallets.tgUserId, tgUserId));
    }
}
