CREATE TABLE "user_daos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tg_user_id" bigint NOT NULL,
	"dao_id" text NOT NULL,
	"notifications_enabled" boolean DEFAULT false NOT NULL,
	"added_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "user_dao_unique" UNIQUE("tg_user_id","dao_id")
);
--> statement-breakpoint
CREATE TABLE "user_wallets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tg_user_id" bigint NOT NULL,
	"wallet_address" text NOT NULL,
	"wc_session_topic_encrypted" text,
	"wc_session_expiry" timestamp with time zone,
	"is_primary" boolean DEFAULT false,
	"created_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "user_wallet_unique" UNIQUE("tg_user_id","wallet_address")
);
