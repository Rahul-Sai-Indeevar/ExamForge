CREATE TABLE "telemetry_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" varchar(24) DEFAULT 'funnel' NOT NULL,
	"name" varchar(80) NOT NULL,
	"user_id" uuid,
	"path" varchar(200),
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "telemetry_events" ADD CONSTRAINT "telemetry_events_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "telemetry_category_name_created_idx" ON "telemetry_events" USING btree ("category","name","created_at");--> statement-breakpoint
CREATE INDEX "telemetry_created_idx" ON "telemetry_events" USING btree ("created_at");