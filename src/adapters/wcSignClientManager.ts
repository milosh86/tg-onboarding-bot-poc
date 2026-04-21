// ============================================================================
// WalletConnect Sign Client adapter.
// The bot acts as a dApp, requesting transaction signatures from users' wallets.
// ============================================================================

import { SignClient } from '@walletconnect/sign-client';
import type {
    Hex,
    ITransactionRequest,
    IWalletConnectManager,
} from '../ports/index.js';

export class WcSignClientManager implements IWalletConnectManager {
    private client: Awaited<ReturnType<typeof SignClient.init>> | null = null;
    private projectId: string;
    private sessionExpiredCallbacks: Array<(topic: string) => void> = [];
    private pendingApprovals = new Map<string, () => Promise<{ topic: string; namespaces: Record<string, { accounts: string[] }> }>>();

    constructor(projectId: string) {
        this.projectId = projectId;
    }

    async init(): Promise<void> {
        this.client = await SignClient.init({
            projectId: this.projectId,
            metadata: {
                name: 'Aragon DAO Bot',
                description: 'Telegram bot for Aragon DAO onboarding',
                url: 'https://app.aragon.org',
                icons: ['https://app.aragon.org/favicon.ico'],
            },
        });

        this.client.on('session_delete', ({ topic }: { topic: string }) => {
            for (const cb of this.sessionExpiredCallbacks) {
                cb(topic);
            }
        });

        this.client.on('session_expire', ({ topic }: { topic: string }) => {
            for (const cb of this.sessionExpiredCallbacks) {
                cb(topic);
            }
        });
    }

    private getClient(): Awaited<ReturnType<typeof SignClient.init>> {
        if (!this.client) {
            throw new Error(
                'WalletConnect client not initialized. Call init() first.',
            );
        }
        return this.client;
    }

    async createPairingUri(
        chains: number[],
    ): Promise<{ uri: string; pairingTopic: string }> {
        const client = this.getClient();

        const { uri, approval } = await client.connect({
            optionalNamespaces: {
                eip155: {
                    methods: [
                        'eth_sendTransaction',
                        'wallet_switchEthereumChain',
                        'wallet_addEthereumChain',
                    ],
                    chains: chains.map((id) => `eip155:${id}`),
                    events: ['chainChanged', 'accountsChanged'],
                },
            },
        });

        if (!uri) {
            throw new Error('Failed to generate WalletConnect URI');
        }

        // WC URI format: wc:<pairing-topic>@2?...
        const pairingTopic = uri.split('@')[0].replace('wc:', '');
        this.pendingApprovals.set(pairingTopic, approval as () => Promise<{ topic: string; namespaces: Record<string, { accounts: string[] }> }>);
        return { uri, pairingTopic };
    }

    async awaitSession(
        pairingTopic: string,
    ): Promise<{ topic: string; address: Hex }> {
        const approval = this.pendingApprovals.get(pairingTopic);
        if (!approval) {
            throw new Error(`No pending approval for pairing topic: ${pairingTopic}`);
        }

        const session = await approval();
        this.pendingApprovals.delete(pairingTopic);

        const account = session.namespaces['eip155']?.accounts[0];
        if (!account) {
            throw new Error('No EIP-155 account in approved session');
        }

        const address = account.split(':')[2] as Hex;
        return { topic: session.topic, address };
    }

    async switchChain(topic: string, chainId: number): Promise<void> {
        const client = this.getClient();
        const session = client.session.get(topic);
        const accounts = session.namespaces['eip155']?.accounts ?? [];

        if (accounts.some((a) => a.startsWith(`eip155:${chainId}:`))) return;

        // Route the switch request through any chain already in the session
        const requestChainId = accounts[0]?.split(':')[1];
        if (!requestChainId) throw new Error('No accounts in WalletConnect session');

        await client.request({
            topic,
            chainId: `eip155:${requestChainId}`,
            request: {
                method: 'wallet_switchEthereumChain',
                params: [{ chainId: `0x${chainId.toString(16)}` }],
            },
        });

        // Wait for the wallet to emit session_update reflecting the new chain.
        // Fall through after 5 s if the wallet doesn't update the session namespace.
        await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 5_000);
            const onUpdate = ({
                topic: t,
                params,
            }: {
                topic: string;
                params: { namespaces: Record<string, { accounts?: string[] }> };
            }) => {
                if (t !== topic) return;
                const updated = params.namespaces?.['eip155']?.accounts ?? [];
                if (updated.some((a) => a.startsWith(`eip155:${chainId}:`))) {
                    clearTimeout(timer);
                    client.off('session_update', onUpdate);
                    resolve();
                }
            };
            client.on('session_update', onUpdate);
        });
    }

    async requestTransaction(
        topic: string,
        tx: ITransactionRequest,
        chainId: number,
    ): Promise<Hex> {
        const client = this.getClient();

        const session = client.session.get(topic);
        const accounts = session.namespaces['eip155']?.accounts ?? [];
        const account = accounts.find((a) => a.startsWith(`eip155:${chainId}:`));
        if (!account) {
            throw new Error(`Chain ${chainId} not found in WalletConnect session`);
        }

        const address = account.split(':')[2];

        const result = await client.request<string>({
            topic,
            chainId: `eip155:${chainId}`,
            request: {
                method: 'eth_sendTransaction',
                params: [
                    {
                        from: address,
                        to: tx.to,
                        data: tx.data,
                        value:
                            tx.value > 0n
                                ? `0x${tx.value.toString(16)}`
                                : '0x0',
                    },
                ],
            },
        });

        return result as Hex;
    }

    getSessionAddress(topic: string): Hex | null {
        const client = this.getClient();

        try {
            const session = client.session.get(topic);
            const account = session.namespaces['eip155']?.accounts[0];
            if (!account) {
                return null;
            }

            const address = account.split(':')[2];
            return (address as Hex) ?? null;
        } catch {
            return null;
        }
    }

    async disconnectSession(topic: string): Promise<void> {
        const client = this.getClient();
        await client.disconnect({
            topic,
            reason: { code: 6000, message: 'User disconnected' },
        });
    }

    onSessionExpired(callback: (topic: string) => void): void {
        this.sessionExpiredCallbacks.push(callback);
    }
}
