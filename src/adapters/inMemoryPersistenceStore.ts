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
    private seenProposalIds = new Map<string, string[]>();

    private userDaoKey(tgUserId: number, daoId: string): string {
        return `${tgUserId}:${daoId}`;
    }

    async addUserDao(tgUserId: number, daoId: string): Promise<void> {
        const key = this.userDaoKey(tgUserId, daoId);
        if (!this.userDaos.has(key)) {
            this.userDaos.set(key, {
                tgUserId,
                daoId,
                notificationsEnabled: true,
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

    async setNotificationsEnabled(
        tgUserId: number,
        daoId: string,
        enabled: boolean,
    ): Promise<void> {
        const existing = this.userDaos.get(this.userDaoKey(tgUserId, daoId));
        if (existing) existing.notificationsEnabled = enabled;
    }

    async getDaoIdsWithSubscribers(): Promise<string[]> {
        const ids = new Set<string>();
        for (const d of this.userDaos.values()) {
            if (d.notificationsEnabled) ids.add(d.daoId);
        }
        return Array.from(ids);
    }

    async getSubscribers(daoId: string): Promise<number[]> {
        return Array.from(this.userDaos.values())
            .filter((d) => d.daoId === daoId && d.notificationsEnabled)
            .map((d) => d.tgUserId);
    }

    async getSeenProposalIds(daoId: string): Promise<string[]> {
        return this.seenProposalIds.get(daoId) ?? [];
    }

    async setSeenProposalIds(daoId: string, ids: string[]): Promise<void> {
        this.seenProposalIds.set(daoId, ids);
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
