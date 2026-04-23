CREATE TABLE "dao_proposal_state" (
	"dao_id" text PRIMARY KEY NOT NULL,
	"seen_proposal_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"last_polled_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "user_daos" ALTER COLUMN "notifications_enabled" SET DEFAULT true;--> statement-breakpoint
UPDATE "user_daos" SET "notifications_enabled" = true WHERE "notifications_enabled" = false;