CREATE TABLE "connector_credentials" (
	"id" text NOT NULL,
	"account_id" text NOT NULL,
	"connector_id" text NOT NULL,
	"secret_hash" text NOT NULL,
	"scopes" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "connector_credentials_account_id_id_pk" PRIMARY KEY("account_id","id")
);
--> statement-breakpoint
ALTER TABLE "connector_credentials" ADD CONSTRAINT "connector_credentials_connector_fk" FOREIGN KEY ("account_id","connector_id") REFERENCES "public"."connectors"("account_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "connector_credentials_secret_uidx" ON "connector_credentials" USING btree ("secret_hash");--> statement-breakpoint
CREATE INDEX "connector_credentials_connector_idx" ON "connector_credentials" USING btree ("account_id","connector_id");