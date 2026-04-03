# Aragon DAO Telegram Onboarding Bot

A Telegram bot that guides users through DAO onboarding — wallet connection via WalletConnect, token wrapping, locking, and delegation — all from within Telegram.

## Tech Stack

- **Runtime**: Node.js with [tsx](https://github.com/privatenumber/tsx)
- **Bot framework**: [grammY](https://grammy.dev/) with conversations plugin
- **Database**: PostgreSQL via [Drizzle ORM](https://orm.drizzle.team/)
- **Session storage**: Redis via `@grammyjs/storage-redis`
- **Wallet integration**: WalletConnect v2
- **Blockchain**: [viem](https://viem.sh/) for on-chain reads and transaction building

## Prerequisites

- Node.js >= 24.13.0
- PostgreSQL
- Redis
- A Telegram bot token (from [@BotFather](https://t.me/BotFather))
- A WalletConnect project ID (from [WalletConnect Cloud](https://cloud.walletconnect.com/))

## Setup

### 1. Install dependencies

```bash
cd tg-onboarding-bot
pnpm install
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Fill in the required values in `.env`:

| Variable | Required | Description |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | Yes | Bot token from BotFather |
| `WALLETCONNECT_PROJECT_ID` | Yes | WalletConnect Cloud project ID |
| `DATABASE_URL` | Yes | PostgreSQL connection string (e.g. `postgres://user:password@localhost:5432/aragon_bot`) |
| `ENCRYPTION_KEY` | Yes | 32-byte hex key for encrypting WC session topics at rest. Generate with `openssl rand -hex 32` |
| `REDIS_URL` | No | Redis connection string (defaults to `redis://localhost:6379`) |
| `ARAGON_API_URL` | No | Aragon backend URL (defaults to `https://api.aragon.org`) |
| `ALCHEMY_API_KEY` | No | Alchemy API key for RPC access |

### 3. Set up the database

Generate and run migrations:

```bash
npm run db:generate
npm run db:migrate
```

Or push the schema directly to the database (useful during development):

```bash
npm run db:push
```

### 4. Start the bot

Development (with hot reload):

```bash
npm run dev
```

Production:

```bash
npm run start
```

## Bot Commands

| Command | Description |
|---|---|
| `/start` | Welcome message and help |
| `/connect` | Connect wallet via WalletConnect |
| `/disconnect` | Disconnect wallet |
| `/onboard` | Start DAO onboarding (wrap, lock, delegate) |
| `/status` | Check onboarding status |
| `/proposals` | View active proposals |
| `/register` | Link a DAO to the current group (admin only) |
| `/unregister` | Unlink a DAO from the current group (admin only) |

## Architecture

The bot follows a **ports & adapters** (hexagonal) architecture:

```
src/
├── ports/          # Interfaces for all external dependencies
├── adapters/       # Implementations (viem, WalletConnect, Drizzle, grammY)
├── commands/       # Telegram command handlers
├── conversations/  # Multi-step conversation flows (connect, onboard, delegate, wrap, lock)
├── contracts/      # ABI definitions and transaction builder
├── db/             # Drizzle schema and DB initialization
├── utils/          # Encryption, formatting helpers
├── bot.ts          # Bot setup (middleware, sessions, command routing)
├── config.ts       # Environment variable configuration
├── types.ts        # Grammy context and service type definitions
└── index.ts        # Entry point
```

## Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start with hot reload (tsx watch) |
| `npm run start` | Start in production mode |
| `npm run type-check` | Run TypeScript type checking |
| `npm run test` | Run tests (vitest) |
| `npm run test:watch` | Run tests in watch mode |
| `npm run db:generate` | Generate Drizzle migrations |
| `npm run db:migrate` | Run Drizzle migrations |
| `npm run db:push` | Push schema directly to DB |
