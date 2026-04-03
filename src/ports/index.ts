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

export interface IDao {
    id: string;
    address: string;
    network: string;
    name: string;
    description?: string;
    pluginType: string;
    pluginAddress: string;
    governanceTokenAddress?: string;
    underlyingTokenAddress?: string;
    lockManagerAddress?: string;
}

export interface IProposal {
    id: string;
    title: string;
    status: string;
    startDate: string;
    endDate: string;
    slug: string;
}

export interface IMember {
    address: string;
    votingPower: string;
    delegatee?: string;
}

export interface IDaoRegistration {
    id?: string;
    daoId: string;
    daoAddress: string;
    network: string;
    pluginType: string;
    pluginAddress: string;
    tgChatId: number;
    adminTgUserId: number;
    governanceTokenAddress?: string;
    underlyingTokenAddress?: string;
    lockManagerAddress?: string;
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
    getLockedBalance(
        chainId: number,
        lockManager: Hex,
        account: Hex,
    ): Promise<bigint>;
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
    requestTransaction(topic: string, tx: ITransactionRequest): Promise<Hex>;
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
    buildWrap(
        governanceToken: Hex,
        account: Hex,
        amount: bigint,
    ): ITransactionRequest;
    buildUnwrap(
        governanceToken: Hex,
        account: Hex,
        amount: bigint,
    ): ITransactionRequest;
    buildDelegate(token: Hex, delegatee: Hex): ITransactionRequest;
    buildLock(lockManager: Hex, amount: bigint): ITransactionRequest;
    buildUnlock(lockManager: Hex): ITransactionRequest;
    buildCreateLock(escrowContract: Hex, amount: bigint): ITransactionRequest;
}

// --- Port: Persistence Store ---

export interface IPersistenceStore {
    registerDao(params: IDaoRegistration): Promise<void>;
    getDaoByChat(chatId: number): Promise<IDaoRegistration | null>;
    unregisterDao(chatId: number): Promise<void>;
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
