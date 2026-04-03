// ============================================================================
// Drizzle-based persistence store adapter.
// Handles DAO registrations and wallet connections in PostgreSQL.
// ============================================================================

import { eq } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { daoRegistrations, userWallets } from '../db/schema.js';
import type {
    Hex,
    IDaoRegistration,
    IPersistenceStore,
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

    async registerDao(params: IDaoRegistration): Promise<void> {
        await this.db
            .insert(daoRegistrations)
            .values({
                daoId: params.daoId,
                daoAddress: params.daoAddress,
                network: params.network,
                pluginType: params.pluginType,
                pluginAddress: params.pluginAddress,
                tgChatId: params.tgChatId,
                adminTgUserId: params.adminTgUserId,
                governanceTokenAddress: params.governanceTokenAddress,
                underlyingTokenAddress: params.underlyingTokenAddress,
                lockManagerAddress: params.lockManagerAddress,
            })
            .onConflictDoUpdate({
                target: [daoRegistrations.daoId, daoRegistrations.tgChatId],
                set: {
                    daoAddress: params.daoAddress,
                    network: params.network,
                    pluginType: params.pluginType,
                    pluginAddress: params.pluginAddress,
                    adminTgUserId: params.adminTgUserId,
                    governanceTokenAddress: params.governanceTokenAddress,
                    underlyingTokenAddress: params.underlyingTokenAddress,
                    lockManagerAddress: params.lockManagerAddress,
                },
            });
    }

    async getDaoByChat(chatId: number): Promise<IDaoRegistration | null> {
        const rows = await this.db
            .select()
            .from(daoRegistrations)
            .where(eq(daoRegistrations.tgChatId, chatId))
            .limit(1);

        const row = rows[0];
        if (!row) {
            return null;
        }

        return {
            id: row.id,
            daoId: row.daoId,
            daoAddress: row.daoAddress,
            network: row.network,
            pluginType: row.pluginType,
            pluginAddress: row.pluginAddress,
            tgChatId: row.tgChatId,
            adminTgUserId: row.adminTgUserId,
            governanceTokenAddress: row.governanceTokenAddress ?? undefined,
            underlyingTokenAddress: row.underlyingTokenAddress ?? undefined,
            lockManagerAddress: row.lockManagerAddress ?? undefined,
        };
    }

    async unregisterDao(chatId: number): Promise<void> {
        await this.db
            .delete(daoRegistrations)
            .where(eq(daoRegistrations.tgChatId, chatId));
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
        if (!row) {
            return null;
        }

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
