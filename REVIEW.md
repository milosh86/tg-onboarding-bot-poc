# Review: `tg-onboarding-bot`

Overall this is a well-architected prototype — ports & adapters is done properly, encryption-at-rest for WC topics is correct (AES-256-GCM with per-message salt/IV), and the domain model maps cleanly to Aragon plugins. The gaps are mostly what you'd expect for a bot that's not yet hardened for production load: thin tests, no rate limiting, weak input validation, no deployment story.

Below, issues are grouped by priority, then a section on features worth adding (with benchmarks vs. battle-tested bots).

---

## 1. Critical — fix soon

### 1.1 Seed-phrase filter is over-aggressive and destructive
`src/utils/format.ts:5` — `/\b(\w+\s+){11,23}\w+\b/` matches **any 12–24 word sequence**, not just BIP-39. A user pasting a proposal summary, a tweet, a question, or really any long sentence gets their message silently deleted (`src/bot.ts:38–47`, failures swallowed with `.catch(() => undefined)`).

Two fixes:
- Validate matched words against the BIP-39 wordlist (`@scure/bip39/wordlists/english`). A real seed phrase has a ~100% wordlist hit rate; random prose has ~1–5%.
- Only run in private chats. In group chats, deleting unrelated messages will kill trust (and the bot needs admin to delete, which is another failure mode).
- Log what got flagged (sample with PII stripped) so you can measure false-positive rate.

### 1.2 `ALCHEMY_API_KEY` is read but never used
`src/config.ts:32–33` exposes `rpc.alchemyApiKey()`, but `ViemBlockchainReader.getClient` calls `http()` with no URL (`src/adapters/viemBlockchainReader.ts:41`). Every read hits viem's rotating public RPCs — rate-limited, slow, and prone to "429 Too Many Requests" in production. CLAUDE.md even claims "RPC URLs are built from ALCHEMY_API_KEY if set" — the docs lie.

Fix: build chain-specific Alchemy URLs (`https://${chainName}.g.alchemy.com/v2/${key}`) when the key is set. Cache timing: at 6s notifier polls × multiple DAOs × multiple chains, you will hit public-RPC limits within days.

### 1.3 Global error handler is mute
`src/bot.ts:93–95`:
```ts
bot.catch((err) => { logger.error(err.error, 'Bot error'); });
```
If `blockchain.getVotes` rejects mid-conversation, the user sees nothing, the conversation state is left hanging in Redis, and there's no way to recover other than `/start`. Reply to `err.ctx` with a friendly message + instructions to try again, and consider calling `ctx.conversation.exit()` to clean state.

### 1.4 No rate limiting anywhere
No per-user or per-chat throttling. Any user can spam `/status`, `/proposals`, or `/onboard`, each of which fans out to ~3–6 RPC reads + an Aragon API call. `@grammyjs/ratelimiter` is a 5-line add — do it before the service is public.

### 1.5 Notifier polls every 6 seconds by default
`src/config.ts:40` — `PROPOSAL_POLL_INTERVAL_MS` defaults to 6000. For N DAOs, that's `N / 6s` Aragon API calls. At even 50 DAOs, you'll get throttled or flagged. Raise the default to 30–60s; stagger poll start times so a crash-restart doesn't stampede the backend.

### 1.6 `encrypt()` uses scrypt on every write
`src/utils/encryption.ts:20–38` — scrypt with default params (~64 MB memory, ~50–100 ms) is run on every `linkWallet` / `updateSessionTopic` call, and again on every `getWallet` read. For a connection flow this is fine; for the notifier fanout (which calls `getWallet` per subscriber per proposal) it will become a bottleneck. Two options:
- Replace scrypt with HKDF over a static master key (appropriate here since you're encrypting random 64-char WC topics, not low-entropy passwords).
- Or: derive the key once at startup and cache it, then use just AES-GCM per record (move salt into the key, not per-record).

---

## 2. Architectural / code quality

### 2.1 `escapeMarkdown` covers wrong characters
`src/utils/format.ts:26` — `text.replace(/[_*`[]/g, '\\$&')` misses `]` and Telegram's legacy Markdown also interprets `*` and `_` only when balanced. Safer to migrate to `parse_mode: 'MarkdownV2'` and escape the full set `_*[]()~\`>#+-=|{}.!` — the current approach will break on any proposal title containing a `.`, `(`, or `-`.

### 2.2 WC account parser is unsafe
`src/adapters/wcSignClientManager.ts` — `account.split(':')[2]` with no bounds check will crash on malformed CAIP-10. Add a regex check or zod schema — cheap, prevents a hard-to-debug runtime error.

### 2.3 `Promise.all` without per-promise error handling
`src/commands/status.ts` reads votes + balance in parallel; a single RPC error aborts the command silently. Wrap in `Promise.allSettled` and surface partial results (or a single clear "couldn't reach RPC" message).

### 2.4 ENS resolution missing
The TODO at `src/conversations/delegationOnboarding.ts:94` — viem has `getEnsAddress` / `getEnsName` built in. Users typing `alice.eth` today get "invalid address". ~10 lines to fix, large UX win.

### 2.5 `is_primary` is written but never read
`src/db/schema.ts` — dead field. Either wire it up (multi-wallet support) or drop it in the next migration.

### 2.6 No migration cleanup for expired WC sessions
`user_wallets.wc_session_expiry` is set but nothing ever deletes expired rows. Over time the table fills with dead sessions whose topics are cryptographic garbage. Add a daily job (or a lazy sweep in `getWallet`) that nukes rows where `wc_session_expiry < now()`.

### 2.7 No idempotency on `/onboard` retries
If a user signs the delegate tx, the bot polls for receipt (`blockchain.waitForTransaction`), then the bot restarts — the conversation state is gone and the user is told to `/onboard` again, which will re-detect "not delegated" (because the tx may still be pending) and re-prompt. Store tx hashes keyed by `(userId, daoId, action)` so re-runs can resume instead of re-sign.

### 2.8 `activeDaoId` in Redis session but DAO data isn't cached
Every `/status`, `/proposals`, `/dao` command re-fetches `getDao(id)` from Aragon. Cache for 60s in Redis (keyed by `dao:${id}`) — the DAO metadata barely changes.

---

## 3. Testing & DevOps

### 3.1 Test coverage is ~1 file out of ~25
Only `proposalNotifier.test.ts` exists. Priorities, highest ROI first:
1. `encryption.ts` — round-trip test, malformed-input test. It's 60 lines and it gates all wallet recovery.
2. `containsSeedPhrase` — table-driven, including the BIP-39 wordlist check when you add it.
3. `onboardConversation` — the plugin-routing logic at `src/commands/onboard.ts` is dense and easy to break. Mock the ports, test each branch (no wallet, no balance, escrow present with balance, already delegated, etc.).
4. `escrowLockOnboarding` allowance/approve path — two-tx flow is where most bugs hide.

### 3.2 No CI
No `.github/workflows`. Add one that runs `npm run type-check && npm test` on PRs. ~20 lines of YAML.

### 3.3 No Dockerfile / compose
For a bot that needs Postgres + Redis + a long-running process, a `docker-compose.yml` for local dev and a production `Dockerfile` are table stakes. Also: no `HEALTHCHECK`, no `/health` endpoint — most hosting platforms (Fly, Railway, Render) want one.

### 3.4 No structured logging of user actions
`pino` is wired up but the app logs almost nothing. At minimum: log command invocations, conversation enter/exit, tx hashes submitted, tx receipt status. Redact `tg_user_id` to a salted hash if privacy matters, but you need this to debug production.

### 3.5 No secrets validation at boot
`config.ts` lazily reads env vars with `requireEnv`. If `ENCRYPTION_KEY` is missing or wrong-length, you won't know until the first `linkWallet` call days later. Add a `validateConfig()` called from `index.ts` on startup: check token format, `ENCRYPTION_KEY` is 32+ bytes, `DATABASE_URL` parses, Redis reachable.

---

## 4. Features worth adding

### 4.1 Group-chat mode with inline action prompts
Right now everything is DM-only. Battle-tested examples — [@RoseBot](https://missrose.bot/), @Tip.cc, @CollabLand — work in group chats via inline keyboards that redirect to DM for sensitive actions ("Tap to connect wallet → opens DM"). For an onboarding bot, the DAO's Telegram group is exactly where members are; requiring everyone to DM the bot first is a 50%+ drop-off. Implementation: handle `/onboard@botname` in groups, reply with a single button `url: t.me/YourBot?start=dao_${daoId}` that jumps to DM with the deep link pre-filled (you already parse the deep link in `start.ts`).

### 4.2 Proposal voting from the notification
Notifications currently say "proposal X was created". Add inline buttons `[Yes] [No] [Abstain]` on the notification itself. Tapping jumps to DM and triggers a new `voteConversation` that signs a `vote()` tx via WC. This is the one thing that would 10x engagement — the analogue to @CollabLand's "gate your Discord by voting" flow.

### 4.3 Proposal summaries via LLM
Aragon proposal bodies are often walls of markdown. A 3-sentence summary attached to each notification is a huge QoL win. Cache per proposal (summaries don't change after creation) — call once, store in `dao_proposal_state` or a new `proposal_summary` table.

### 4.4 Voting-power / lock status digest
Weekly/on-demand: "You hold X tokens, Y are locked until Z, you've delegated to W, you've voted on N/M proposals in the last 30 days." Compare: @Snapshot bot posts per-space vote reminders, @Boardroom posts weekly digests. Easy win because all the reads are already implemented.

### 4.5 Multiple wallets per user
`is_primary` is in the schema but unused. Add `/wallets` → list/add/remove/switch. Useful for users with separate wallets per DAO or delegated-vs-signer wallets.

### 4.6 Lock extension / add-to-lock for ve-token DAOs
Current flow is create-lock only. Real ve-token users spend more time extending locks than creating them. `increaseAmount` and `increaseLockTime` from the veEscrow ABI are trivial to add.

### 4.7 Transaction simulation preview
Before sending a tx through WC, call `publicClient.simulateContract` and show the user: "This will delegate X votes to Y. Gas: ~Z." Failure to simulate → abort. Prevents the classic "user signs a failing tx, pays gas for nothing". Several wallets do this client-side now, but bot-side simulation is still rare and a differentiator.

### 4.8 Admin/DAO-owner commands
README mentions `/register` and `/unregister` but they don't exist. Give DAO admins (verified via on-chain role on the DAO's admin plugin) commands to:
- Pin a DAO to a group (auto-subscribes all members to notifications)
- Customize the welcome message (`/start` deep-link lands on this)
- Set a voting reminder schedule

Think of how @CollabLand gates Discord by on-chain role — equivalent for Telegram.

### 4.9 ENS/Farcaster/Basename display
When showing delegate addresses, proposal authors, etc., reverse-resolve via viem. `vitalik.eth` beats `0xd8dA...6045` in every measurable way.

### 4.10 Fallback UI when a wallet rejects a network-switch
`wcSignClientManager.ts` has a 5s timeout on session_update. On wallets that don't support `wallet_switchEthereumChain` over WC (still a long tail — older Rainbow, some hardware-wallet bridges), this silently fails. Detect the timeout specifically and show: "Your wallet didn't switch networks. Please switch to [chain] manually, then tap retry."

### 4.11 Onboarding checklist for DAO admins
When a DAO is registered, walk the admin through: notifications wired, group registered, at least one member has connected a wallet. Acts as health-check + smoke test.

### 4.12 i18n scaffolding
Strings are hard-coded in English throughout conversations. `@grammyjs/i18n` is a drop-in; defer actual translations, but adding the scaffolding now is ~1 day of work and ~5 days later if you wait.

---

## 5. Comparison to battle-tested bots

| Capability | This bot | @RoseBot | @CollabLand | @Snapshot | @Boardroom |
|---|---|---|---|---|---|
| Works in groups | No (DM-only) | Yes | Yes | Yes | Yes |
| Vote from notification | No | n/a | Yes | Yes | Yes |
| Gas / tx simulation preview | No | n/a | Partial | No | No |
| Multi-wallet per user | No | n/a | Yes | Yes | No |
| ENS resolution | No | n/a | Yes | Yes | Yes |
| Rate limiting | No | Yes | Yes | Yes | Yes |
| i18n | No | Yes (~20 langs) | Yes | Yes | No |
| CI / tests / Docker | No | Yes | Yes | Yes | Yes |
| Proposal summaries | No | n/a | No | Partial | Yes |

The two biggest gaps vs. the competition aren't architectural — they're **group-chat mode** and **vote-from-notification**. Those would close most of the functional gap. Everything else on the list is polish.

---

## 6. Suggested order of operations

1. **This week:** ALCHEMY_API_KEY wiring (1.2), rate limiting (1.4), fix the seed-phrase filter (1.1), raise notifier interval (1.5). All are small and unblock going to production.
2. **Next two weeks:** ENS resolution (2.4), tx simulation (4.7), vote-from-notification (4.2), global error UX (1.3).
3. **Month out:** Group-chat mode (4.1), tests for the top-4 modules (3.1), Dockerfile + CI (3.2, 3.3), cleanup migration for expired sessions (2.6).
4. **Backlog / nice-to-have:** proposal summaries (4.3), digests (4.4), multi-wallet (4.5), i18n scaffolding (4.12).
