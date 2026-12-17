BEGIN;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Source" AS ENUM ('post', 'comment', 'dm_incoming', 'dm_draft');

-- CreateEnum
CREATE TYPE "Language" AS ENUM ('he', 'en');

-- CreateEnum
CREATE TYPE "Severity" AS ENUM ('low', 'medium', 'high');

-- CreateEnum
CREATE TYPE "Category" AS ENUM ('harassment', 'hate_speech', 'threats', 'personal_info', 'grooming_signals', 'sexual_content', 'self_harm', 'scam');

-- CreateTable
CREATE TABLE "rules" (
    "ruleId" VARCHAR(64) NOT NULL,
    "category" "Category" NOT NULL,
    "severity" "Severity" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "patternsByLanguage" JSONB NOT NULL,
    "explanationsByLanguage" JSONB NOT NULL,
    "alternativesByLanguage" JSONB NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rules_pkey" PRIMARY KEY ("ruleId")
);

-- CreateTable
CREATE TABLE "rules_version" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "rulesVersion" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "rules_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flag_events" (
    "eventId" VARCHAR(64) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" "Source" NOT NULL,
    "language" "Language" NOT NULL,
    "severity" "Severity" NOT NULL,
    "reportedAt" TIMESTAMPTZ(3),
    "excerpt" VARCHAR(200),
    "submissionId" VARCHAR(64),

    CONSTRAINT "flag_events_pkey" PRIMARY KEY ("eventId")
);

-- CreateTable
CREATE TABLE "flag_event_rules" (
    "eventId" VARCHAR(64) NOT NULL,
    "ruleId" VARCHAR(64) NOT NULL,

    CONSTRAINT "flag_event_rules_pkey" PRIMARY KEY ("eventId","ruleId")
);

-- CreateIndex
CREATE UNIQUE INDEX "flag_events_submissionId_key" ON "flag_events"("submissionId");

-- CreateIndex
CREATE INDEX "flag_events_createdAt_idx" ON "flag_events"("createdAt");

-- CreateIndex
CREATE INDEX "flag_events_reportedAt_idx" ON "flag_events"("reportedAt");

-- AddForeignKey
ALTER TABLE "flag_event_rules" ADD CONSTRAINT "flag_event_rules_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "flag_events"("eventId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flag_event_rules" ADD CONSTRAINT "flag_event_rules_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "rules"("ruleId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE flag_events
  ADD CONSTRAINT event_id_format CHECK ("eventId" ~ '^[A-Za-z0-9_-]{1,64}$'),
  ADD CONSTRAINT report_fields CHECK (
    ("reportedAt" IS NULL AND excerpt IS NULL AND "submissionId" IS NULL)
    OR ("reportedAt" IS NOT NULL AND source <> 'dm_draft'
        AND "submissionId" IS NOT NULL AND "submissionId" ~ '^[A-Za-z0-9_-]{1,64}$'
        AND excerpt IS NOT NULL AND btrim(excerpt) <> '')
  );

ALTER TABLE rules ADD CONSTRAINT rule_id_format CHECK ("ruleId" ~ '^[A-Za-z0-9_-]{1,64}$');
ALTER TABLE rules_version ADD CONSTRAINT single_version CHECK (id = 1);
INSERT INTO rules_version (id) VALUES (1);

CREATE FUNCTION bump_rules_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE rules_version SET "rulesVersion" = "rulesVersion" + 1 WHERE id = 1;
  RETURN NULL;
END;
$$;
CREATE TRIGGER version_on_rule_write AFTER INSERT OR UPDATE OR DELETE ON rules
  FOR EACH ROW EXECUTE FUNCTION bump_rules_version();

-- Only the backend database owner accesses these tables, never a browser client.
ALTER TABLE rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE rules_version ENABLE ROW LEVEL SECURITY;
ALTER TABLE flag_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE flag_event_rules ENABLE ROW LEVEL SECURITY;
COMMIT;
