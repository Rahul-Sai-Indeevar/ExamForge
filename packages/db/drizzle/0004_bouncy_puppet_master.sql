ALTER TABLE "parse_jobs" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "parse_jobs" ADD COLUMN "max_attempts" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "parse_jobs" ADD COLUMN "locked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "parse_jobs" ADD COLUMN "locked_by" varchar(80);--> statement-breakpoint
ALTER TABLE "parse_jobs" ADD COLUMN "next_attempt_at" timestamp with time zone DEFAULT now();--> statement-breakpoint
ALTER TABLE "parse_jobs" ADD COLUMN "metrics" jsonb;--> statement-breakpoint
CREATE INDEX "parse_jobs_queue_idx" ON "parse_jobs" USING btree ("status","next_attempt_at","created_at");