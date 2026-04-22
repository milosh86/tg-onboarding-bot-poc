// ============================================================================
// In-memory persistence store adapter.
// Drop-in replacement for DrizzlePersistenceStore — no database required.
// Useful for local development and testing.
// ============================================================================

import type {
    Hex,
    IPersistenceStore,
    IUserDao,
    IUserWallet,
} from '../ports/index.js';

export class InMemoryPersistenceStore implements IPersistenceStore {
    private userDaos = new Map<string, IUserDao>();
    private wallets = new Map<number, IUserWallet>();

    private userDaoKey(tgUserId: number, daoId: string): string {
        return `${tgUserId}:${daoId}`;
    }

    async addUserDao(tgUserId: number, daoId: string): Promise<void> {
        const key = this.userDaoKey(tgUserId, daoId);
        if (!this.userDaos.has(key)) {
            this.userDaos.set(key, {
                tgUserId,
                daoId,
                notificationsEnabled: false,
                addedAt: new Date(),
            });
        }
    }

    async getUserDaos(tgUserId: number): Promise<IUserDao[]> {
        return Array.from(this.userDaos.values()).filter(
            (d) => d.tgUserId === tgUserId,
        );
    }

    async getUserDao(tgUserId: number, daoId: string): Promise<IUserDao | null> {
        return this.userDaos.get(this.userDaoKey(tgUserId, daoId)) ?? null;
    }

    async removeUserDao(tgUserId: number, daoId: string): Promise<void> {
        this.userDaos.delete(this.userDaoKey(tgUserId, daoId));
    }

    async linkWallet(
        tgUserId: number,
        address: Hex,
        sessionTopic: string,
        sessionExpiry: Date,
    ): Promise<void> {
        this.wallets.set(tgUserId, {
            tgUserId,
            walletAddress: address,
            wcSessionTopic: sessionTopic,
            wcSessionExpiry: sessionExpiry,
            isPrimary: true,
        });
    }

    async getWallet(tgUserId: number): Promise<IUserWallet | null> {
        return this.wallets.get(tgUserId) ?? null;
    }

    async unlinkWallet(tgUserId: number): Promise<void> {
        this.wallets.delete(tgUserId);
    }

    async updateSessionTopic(
        tgUserId: number,
        sessionTopic: string,
        sessionExpiry: Date,
    ): Promise<void> {
        const existing = this.wallets.get(tgUserId);
        if (existing) {
            existing.wcSessionTopic = sessionTopic;
            existing.wcSessionExpiry = sessionExpiry;
        }
    }
}
