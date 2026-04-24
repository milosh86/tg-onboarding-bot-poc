// ============================================================================
// Bot Ports — TypeScript interfaces for all external dependencies.
// Production code injects real adapters. Tests inject mocks/stubs.
// ============================================================================

// --- Shared types ---

export type Hex = `0x${string}`;

export interface ITransactionRequest {
    to: Hex;
    data: Hex;
    value: bigint;
}

export interface ITransactionReceipt {
    transactionHash: Hex;
    status: 'success' | 'reverted';
    blockNumber: bigint;
}

export interface IPaginationParams {
    page?: number;
    limit?: number;
}

export interface IPlugin {
    id?: string;
    pluginType: string;
    pluginAddress: string;
    governanceTokenAddress?: string;
    underlyingTokenAddress?: string;
    votingEscrowAddress?: string;
    isSupported: boolean;
}

export interface IDao {
    id: string;
    address: string;
    network: string;
    name: string;
    description?: string;
    plugins: IPlugin[];
}

export interface IProposal {
    id: string;
    title: string;
    summary?: string;
    description?: string | null;
    startDate: number; // unix seconds
    endDate: number;   // unix seconds
    pluginAddress: string;
}

export interface IMember {
    address: string;
    votingPower: string;
    delegatee?: string;
}

export interface IUserDao {
    tgUserId: number;
    daoId: string;
    notificationsEnabled: boolean;
    addedAt?: Date;
}

export interface IUserWallet {
    tgUserId: number;
    walletAddress: Hex;
    wcSessionTopic?: string;
    wcSessionExpiry?: Date;
    isPrimary: boolean;
}

// --- Port: Blockchain Reader ---

export interface IBlockchainReader {
    getVotes(chainId: number, token: Hex, account: Hex): Promise<bigint>;
    getBalance(chainId: number, token: Hex, account: Hex): Promise<bigint>;
    getDelegate(chainId: number, token: Hex, account: Hex): Promise<Hex>;
    getDecimals(chainId: number, token: Hex): Promise<number>;
    getSymbol(chainId: number, token: Hex): Promise<string>;
    getAllowance(
        chainId: number,
        token: Hex,
        owner: Hex,
        spender: Hex,
    ): Promise<bigint>;
    waitForTransaction(
        chainId: number,
        hash: Hex,
    ): Promise<ITransactionReceipt>;
}

// --- Port: WalletConnect Manager ---

export interface IWalletConnectManager {
    createPairingUri(chains: number[]): Promise<{ uri: string; pairingTopic: string }>;
    awaitSession(pairingTopic: string): Promise<{ topic: string; address: Hex }>;
    switchChain(topic: string, chainId: number): Promise<void>;
    requestTransaction(topic: string, tx: ITransactionRequest, chainId: number): Promise<Hex>;
    getSessionAddress(topic: string): Hex | null;
    disconnectSession(topic: string): Promise<void>;
    onSessionExpired(callback: (topic: string) => void): void;
}

// --- Port: Aragon Backend Client ---

export interface IAragonClient {
    getDao(daoId: string): Promise<IDao>;
    getProposals(
        daoId: string,
        params: IPaginationParams,
    ): Promise<IProposal[]>;
    getMembers(
        pluginAddress: string,
        params: IPaginationParams,
    ): Promise<IMember[]>;
}

// --- Port: Transaction Builder ---

export interface ITransactionBuilder {
    buildApprove(token: Hex, spender: Hex, amount: bigint): ITransactionRequest;
    buildDelegate(token: Hex, delegatee: Hex): ITransactionRequest;
    buildCreateLock(escrowContract: Hex, amount: bigint): ITransactionRequest;
}

// --- Port: Persistence Store ---

export interface IPersistenceStore {
    addUserDao(tgUserId: number, daoId: string): Promise<void>;
    getUserDaos(tgUserId: number): Promise<IUserDao[]>;
    getUserDao(tgUserId: number, daoId: string): Promise<IUserDao | null>;
    removeUserDao(tgUserId: number, daoId: string): Promise<void>;
    setNotificationsEnabled(
        tgUserId: number,
        daoId: string,
        enabled: boolean,
    ): Promise<void>;
    getDaoIdsWithSubscribers(): Promise<string[]>;
    getSubscribers(daoId: string): Promise<number[]>;
    getSeenProposalIds(daoId: string): Promise<string[]>;
    setSeenProposalIds(daoId: string, ids: string[]): Promise<void>;
    linkWallet(
        tgUserId: number,
        address: Hex,
        sessionTopic: string,
        sessionExpiry: Date,
    ): Promise<void>;
    getWallet(tgUserId: number): Promise<IUserWallet | null>;
    unlinkWallet(tgUserId: number): Promise<void>;
    updateSessionTopic(
        tgUserId: number,
        sessionTopic: string,
        sessionExpiry: Date,
    ): Promise<void>;
}

// --- Port: Telegram Sender ---

export interface ITelegramSender {
    sendMessage(
        chatId: number,
        text: string,
        keyboard?: unknown,
    ): Promise<number>;
    sendPhoto(chatId: number, photo: Buffer, caption?: string): Promise<number>;
    deleteMessage(chatId: number, messageId: number): Promise<void>;
}
