ALTER TABLE "projects" ADD COLUMN "workspace_path" text;--> statement-breakpoint
CREATE UNIQUE INDEX "projects_repository_uidx" ON "projects" USING btree ("account_id","repository_uri");--> statement-breakpoint
CREATE UNIQUE INDEX "projects_workspace_uidx" ON "projects" USING btree ("account_id","workspace_path");