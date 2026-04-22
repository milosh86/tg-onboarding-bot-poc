// ============================================================================
// Grammy context and conversation type definitions.
// ============================================================================

import type { Conversation, ConversationFlavor } from '@grammyjs/conversations';
import type { Context, SessionFlavor } from 'grammy';
import type {
    IAragonClient,
    IBlockchainReader,
    IPersistenceStore,
    ITransactionBuilder,
    IWalletConnectManager,
} from './ports';

export interface ISessionData {
    walletAddress?: string;
    wcSessionTopic?: string;
    activeDaoId?: string;
}

export interface IServices {
    blockchain: IBlockchainReader;
    walletConnect: IWalletConnectManager;
    aragon: IAragonClient;
    txBuilder: ITransactionBuilder;
    persistence: IPersistenceStore;
}

// In @grammyjs/conversations v2, ConversationFlavor takes a Context type argument.
// The conversation function receives ConversationContext (plain Context + services),
// while the bot-level context has the ConversationFlavor applied.
export type ConversationContext = Context &
    SessionFlavor<ISessionData> & { services: IServices };

export type BotContext = ConversationFlavor<ConversationContext>;

export type BotConversation = Conversation<BotContext, ConversationContext>;
