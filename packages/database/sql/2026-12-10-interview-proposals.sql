-- Candidate self-scheduling: times offered to a candidate to book their own interview.
-- Additive only. Apply with psql against the target database instead of `prisma db push`,
-- because db push would also drop the app_cache_entries table that lives outside the schema.

CREATE TABLE IF NOT EXISTS "interview_proposals" (
  "id"               TEXT          NOT NULL,
  "application_id"   TEXT          NOT NULL,
  "interviewer_id"   TEXT          NOT NULL,
  "created_by_id"    TEXT          NOT NULL,
  "type"             "InterviewType" NOT NULL DEFAULT 'VIDEO',
  "duration_minutes" INTEGER       NOT NULL DEFAULT 60,
  "slots"            JSONB         NOT NULL DEFAULT '[]',
  "location"         TEXT,
  "meeting_url"      TEXT,
  "message"          TEXT,
  "status"           TEXT          NOT NULL DEFAULT 'PENDING',
  "interview_id"     TEXT,
  "created_at"       TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"       TIMESTAMP(3)  NOT NULL,
  CONSTRAINT "interview_proposals_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "interview_proposals_interview_id_key" ON "interview_proposals"("interview_id");
CREATE INDEX IF NOT EXISTS "interview_proposals_application_id_status_idx" ON "interview_proposals"("application_id", "status");

ALTER TABLE "interview_proposals"
  ADD CONSTRAINT "interview_proposals_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "interview_proposals_interviewer_id_fkey" FOREIGN KEY ("interviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "interview_proposals_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
