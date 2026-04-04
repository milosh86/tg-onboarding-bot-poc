# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Start with hot reload (tsx watch)
npm run start        # Production start
npm run type-check   # TypeScript type checking (no emit)
npm test             # Run all tests (vitest)
npm run test:watch   # Run tests in watch mode
npm run db:generate  # Generate Drizzle migrations from schema changes
npm run db:migrate   # Apply pending migrations
npm run db:push      # Push schema directly to DB (dev shortcut, no migration files)
```

Run a single test file: `npx vitest run src/path/to/file.test.ts`

## Architecture

Ports & adapters (hexagonal) architecture — all external dependencies are abstracted behind interfaces in `src/ports/index.ts` and injected at startup in `src/index.ts`.

**Dependency flow:**
```
index.ts (wires adapters) → bot.ts (Grammy setup) → commands/ → conversations/ → ports
                                                                    ↓
                                                              adapters/ (viem, WC, Drizzle, Aragon)
```

**Key layers:**

- `src/ports/` — TypeScript interfaces (`IBlockchainReader`, `IWalletConnectManager`, `IPersistenceStore`, `IAragonClient`, `ITransactionBuilder`, `ITelegramSender`). Never import adapters directly in conversations or commands — go through `ctx.services`.

- `src/adapters/` — Concrete implementations injected as `IServices` into Grammy context via `bot.use`. Tests should inject mocks implementing the port interfaces.

- `src/conversations/` — Multi-step Grammy conversation flows. Each conversation receives `(conversation: BotConversation, ctx: ConversationContext)`. `ConversationContext` carries `ctx.services` (all ports). Grammy v2 conversations use `await conversation.wait()` for user input suspension.

- `src/contracts/` — Viem ABIs and `ViemTransactionBuilder` (stateless, builds encoded `ITransactionRequest` objects). Network/chain mappings are in `network.ts` (12 EVM chains).

- `src/db/schema.ts` — Two tables: `dao_registrations` (DAO-to-Telegram-group mapping) and `user_wallets` (user address + encrypted WC session topic).

## Context types

Three Grammy context types exist — use the right one:

| Type | Where | Has |
|------|-------|-----|
| `BotContext` | Command handlers, middleware | `ctx.services`, session, conversations flavor |
| `ConversationContext` | Inside conversation functions | `ctx.services`, session (no conversations flavor) |
| `BotConversation` | Conversation function signature | `conversation.wait()`, `conversation.external()` |

## Session storage

- **Redis** (`@grammyjs/storage-redis`): volatile session state — `walletAddress`, `wcSessionTopic` per user
- **PostgreSQL** (Drizzle): persistent data — DAO registrations, user wallet records

WalletConnect session topics are AES-256 encrypted before being stored in PostgreSQL (`src/utils/encryption.ts`).

## Aragon app reference

The symlink `aragon-app/` points to the Aragon web app (`/Users/milosdz/Projects/Aragon/app`) — a Next.js project that contains the canonical business logic for DAOs and onboarding. When implementing or verifying bot behavior, cross-reference:

- `aragon-app/src/plugins/` — plugin implementations: `tokenPlugin`, `lockToVotePlugin`, `multisigPlugin`, `adminPlugin`, etc. Each plugin defines the governance mechanics (wrapping, locking, delegation) that the bot replicates via transactions.
- `aragon-app/src/modules/governance/` — proposal and voting flows.
- `aragon-app/src/modules/createDao/` — DAO creation flow and config shapes.

The bot's `IDao`, `IProposal`, `IMember` port types and the `AragonBackendClient` API calls should match what this app uses.

## Important conventions

- The bot has a seed phrase detection middleware in `bot.ts` that auto-deletes messages containing potential seed phrases — don't remove this.
- All blockchain reads use `viem` public clients created per chain ID in `ViemBlockchainReader`. RPC URLs are built from `ALCHEMY_API_KEY` if set, otherwise fall back to public endpoints.
- WalletConnect Sign Client is initialized once and reused. Session expiry events call `onSessionExpired` callbacks registered via `IWalletConnectManager.onSessionExpired()`.
- `src/config.ts` is the single source for all environment variable access — add new env vars there.
