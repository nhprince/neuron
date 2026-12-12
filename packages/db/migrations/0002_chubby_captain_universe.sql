CREATE TABLE "context_deliveries" (
	"id" text NOT NULL,
	"account_id" text NOT NULL,
	"connector_id" text NOT NULL,
	"project_id" text,
	"query" text NOT NULL,
	"allowed_sensitivities" jsonb NOT NULL,
	"include_inferred" boolean NOT NULL,
	"include_recent_sources" boolean NOT NULL,
	"max_tokens" integer NOT NULL,
	"max_items" integer NOT NULL,
	"memory_ids" jsonb NOT NULL,
	"recent_source_ids" jsonb NOT NULL,
	"estimated_tokens" integer NOT NULL,
	"omitted_items" integer NOT NULL,
	"omitted_sources" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "context_deliveries_account_id_id_pk" PRIMARY KEY("account_id","id")
);
--> statement-breakpoint
ALTER TABLE "context_deliveries" ADD CONSTRAINT "context_deliveries_connector_fk" FOREIGN KEY ("account_id","connector_id") REFERENCES "public"."connectors"("account_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "context_deliveries" ADD CONSTRAINT "context_deliveries_project_fk" FOREIGN KEY ("account_id","project_id") REFERENCES "public"."projects"("account_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "context_deliveries_account_idx" ON "context_deliveries" USING btree ("account_id","created_at");