-- Job alerts: candidates save a search and are notified when a matching job is published.
-- Additive only. Apply with psql instead of `prisma db push` (see the interview proposals script).

CREATE TABLE IF NOT EXISTS "job_alerts" (
  "id"                   TEXT            NOT NULL,
  "candidate_account_id" TEXT            NOT NULL,
  "department"           TEXT,
  "location"             TEXT,
  "employment_type"      "EmploymentType",
  "keywords"             TEXT,
  "created_at"           TIMESTAMP(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"           TIMESTAMP(3)    NOT NULL,
  CONSTRAINT "job_alerts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "job_alerts_candidate_account_id_idx" ON "job_alerts"("candidate_account_id");

ALTER TABLE "job_alerts"
  ADD CONSTRAINT "job_alerts_candidate_account_id_fkey" FOREIGN KEY ("candidate_account_id") REFERENCES "candidate_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
