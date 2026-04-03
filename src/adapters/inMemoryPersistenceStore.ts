// ============================================================================
// In-memory persistence store adapter.
// Drop-in replacement for DrizzlePersistenceStore — no database required.
// Useful for local development and testing.
// ============================================================================

import type {
    Hex,
    IDaoRegistration,
    IPersistenceStore,
    IUserWallet,
} from '../ports/index.js';

export class InMemoryPersistenceStore implements IPersistenceStore {
    private daos = new Map<number, IDaoRegistration>();
    private wallets = new Map<number, IUserWallet>();

    async registerDao(params: IDaoRegistration): Promise<void> {
        this.daos.set(params.tgChatId, { ...params });
    }

    async getDaoByChat(chatId: number): Promise<IDaoRegistration | null> {
        return this.daos.get(chatId) ?? null;
    }

    async unregisterDao(chatId: number): Promise<void> {
        this.daos.delete(chatId);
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