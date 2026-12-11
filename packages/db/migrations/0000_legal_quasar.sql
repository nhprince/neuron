CREATE TABLE "accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "connectors" (
	"id" text NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"surface" text NOT NULL,
	"installation_id" text NOT NULL,
	"adapter_version" text NOT NULL,
	"capture_capability" text DEFAULT 'unknown' NOT NULL,
	"retrieval_capability" text DEFAULT 'unknown' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"capabilities_verified_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connectors_account_id_id_pk" PRIMARY KEY("account_id","id")
);
--> statement-breakpoint
CREATE TABLE "conversation_projects" (
	"account_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"project_id" text NOT NULL,
	"assigned_by" text NOT NULL,
	"confidence" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversation_projects_account_id_conversation_id_project_id_pk" PRIMARY KEY("account_id","conversation_id","project_id")
);
--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" text NOT NULL,
	"account_id" text NOT NULL,
	"connector_id" text NOT NULL,
	"provider_conversation_id" text NOT NULL,
	"title" text,
	"project_hint" jsonb,
	"last_message_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversations_account_id_id_pk" PRIMARY KEY("account_id","id")
);
--> statement-breakpoint
CREATE TABLE "extraction_jobs" (
	"id" text NOT NULL,
	"account_id" text NOT NULL,
	"source_message_id" text NOT NULL,
	"kind" text DEFAULT 'memory_extraction' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_at" timestamp with time zone,
	"locked_by" text,
	"last_error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "extraction_jobs_account_id_id_pk" PRIMARY KEY("account_id","id")
);
--> statement-breakpoint
CREATE TABLE "extraction_runs" (
	"id" text NOT NULL,
	"account_id" text NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"schema_version" integer NOT NULL,
	"status" text NOT NULL,
	"source_message_count" integer DEFAULT 0 NOT NULL,
	"candidate_count" integer DEFAULT 0 NOT NULL,
	"error_code" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "extraction_runs_account_id_id_pk" PRIMARY KEY("account_id","id")
);
--> statement-breakpoint
CREATE TABLE "memories" (
	"id" text NOT NULL,
	"account_id" text NOT NULL,
	"project_id" text,
	"kind" text NOT NULL,
	"current_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "memories_account_id_id_pk" PRIMARY KEY("account_id","id")
);
--> statement-breakpoint
CREATE TABLE "memory_evidence" (
	"id" text NOT NULL,
	"account_id" text NOT NULL,
	"memory_id" text NOT NULL,
	"memory_version" integer NOT NULL,
	"source_message_id" text NOT NULL,
	"excerpt" text,
	"start_offset" integer,
	"end_offset" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "memory_evidence_account_id_id_pk" PRIMARY KEY("account_id","id")
);
--> statement-breakpoint
CREATE TABLE "memory_revisions" (
	"memory_id" text NOT NULL,
	"account_id" text NOT NULL,
	"version" integer NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"epistemic_status" text NOT NULL,
	"confidence" double precision NOT NULL,
	"sensitivity" text NOT NULL,
	"lifecycle" text NOT NULL,
	"valid_from" timestamp with time zone,
	"valid_until" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"extraction_run_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "memory_revisions_account_id_memory_id_version_pk" PRIMARY KEY("account_id","memory_id","version")
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" text NOT NULL,
	"account_id" text NOT NULL,
	"name" text NOT NULL,
	"repository_uri" text,
	"summary" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "projects_account_id_id_pk" PRIMARY KEY("account_id","id")
);
--> statement-breakpoint
CREATE TABLE "source_messages" (
	"id" text NOT NULL,
	"account_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"connector_id" text NOT NULL,
	"provider_message_id" text,
	"idempotency_key" text NOT NULL,
	"content_hash" text NOT NULL,
	"role" text NOT NULL,
	"segments" jsonb NOT NULL,
	"text_content" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"captured_at" timestamp with time zone NOT NULL,
	"source_uri" text,
	"adapter_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "source_messages_account_id_id_pk" PRIMARY KEY("account_id","id")
);
--> statement-breakpoint
ALTER TABLE "connectors" ADD CONSTRAINT "connectors_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_projects" ADD CONSTRAINT "conversation_projects_conversation_fk" FOREIGN KEY ("account_id","conversation_id") REFERENCES "public"."conversations"("account_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_projects" ADD CONSTRAINT "conversation_projects_project_fk" FOREIGN KEY ("account_id","project_id") REFERENCES "public"."projects"("account_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_account_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_connector_fk" FOREIGN KEY ("account_id","connector_id") REFERENCES "public"."connectors"("account_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extraction_jobs" ADD CONSTRAINT "extraction_jobs_source_message_fk" FOREIGN KEY ("account_id","source_message_id") REFERENCES "public"."source_messages"("account_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extraction_runs" ADD CONSTRAINT "extraction_runs_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memories" ADD CONSTRAINT "memories_account_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memories" ADD CONSTRAINT "memories_project_fk" FOREIGN KEY ("account_id","project_id") REFERENCES "public"."projects"("account_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memory_evidence" ADD CONSTRAINT "memory_evidence_revision_fk" FOREIGN KEY ("account_id","memory_id","memory_version") REFERENCES "public"."memory_revisions"("account_id","memory_id","version") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memory_evidence" ADD CONSTRAINT "memory_evidence_source_message_fk" FOREIGN KEY ("account_id","source_message_id") REFERENCES "public"."source_messages"("account_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memory_revisions" ADD CONSTRAINT "memory_revisions_memory_fk" FOREIGN KEY ("account_id","memory_id") REFERENCES "public"."memories"("account_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memory_revisions" ADD CONSTRAINT "memory_revisions_extraction_run_fk" FOREIGN KEY ("account_id","extraction_run_id") REFERENCES "public"."extraction_runs"("account_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_messages" ADD CONSTRAINT "source_messages_conversation_fk" FOREIGN KEY ("account_id","conversation_id") REFERENCES "public"."conversations"("account_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_messages" ADD CONSTRAINT "source_messages_connector_fk" FOREIGN KEY ("account_id","connector_id") REFERENCES "public"."connectors"("account_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "connectors_installation_uidx" ON "connectors" USING btree ("account_id","provider_id","surface","installation_id");--> statement-breakpoint
CREATE INDEX "connectors_account_idx" ON "connectors" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "conversation_projects_project_idx" ON "conversation_projects" USING btree ("account_id","project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "conversations_provider_uidx" ON "conversations" USING btree ("account_id","connector_id","provider_conversation_id");--> statement-breakpoint
CREATE INDEX "conversations_recent_idx" ON "conversations" USING btree ("account_id","last_message_at");--> statement-breakpoint
CREATE UNIQUE INDEX "extraction_jobs_message_kind_uidx" ON "extraction_jobs" USING btree ("account_id","source_message_id","kind");--> statement-breakpoint
CREATE INDEX "extraction_jobs_work_idx" ON "extraction_jobs" USING btree ("status","available_at");--> statement-breakpoint
CREATE INDEX "extraction_runs_account_idx" ON "extraction_runs" USING btree ("account_id","started_at");--> statement-breakpoint
CREATE INDEX "memories_project_idx" ON "memories" USING btree ("account_id","project_id");--> statement-breakpoint
CREATE INDEX "memory_evidence_source_idx" ON "memory_evidence" USING btree ("account_id","source_message_id");--> statement-breakpoint
CREATE INDEX "memory_revisions_current_idx" ON "memory_revisions" USING btree ("account_id","memory_id","version");--> statement-breakpoint
CREATE INDEX "projects_account_idx" ON "projects" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "source_messages_idempotency_uidx" ON "source_messages" USING btree ("account_id","connector_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "source_messages_conversation_order_idx" ON "source_messages" USING btree ("account_id","conversation_id","occurred_at");--> statement-breakpoint
CREATE INDEX "source_messages_content_hash_idx" ON "source_messages" USING btree ("account_id","content_hash");