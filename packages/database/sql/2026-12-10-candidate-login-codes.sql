-- Passwordless sign-in for the careers site: a 6 digit code emailed to the candidate.
-- Codes are stored as an HMAC, never in plain text. Additive only; apply with psql, not `prisma db push`.

CREATE TABLE IF NOT EXISTS "candidate_login_codes" (
  "id"          TEXT         NOT NULL,
  "email"       TEXT         NOT NULL,
  "code_hash"   TEXT         NOT NULL,
  "attempts"    INTEGER      NOT NULL DEFAULT 0,
  "expires_at"  TIMESTAMP(3) NOT NULL,
  "verified_at" TIMESTAMP(3),
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "candidate_login_codes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "candidate_login_codes_email_created_at_idx" ON "candidate_login_codes"("email", "created_at");
