ALTER TABLE "Insight"
ADD COLUMN "source" VARCHAR(16) NOT NULL DEFAULT 'RULE',
ADD COLUMN "details" JSONB;

CREATE TABLE "InsightGenerationLock" (
    "userId" UUID NOT NULL,
    "period" VARCHAR(20) NOT NULL,
    "leaseToken" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InsightGenerationLock_pkey" PRIMARY KEY ("userId", "period")
);

CREATE INDEX "InsightGenerationLock_expiresAt_idx"
ON "InsightGenerationLock"("expiresAt");

ALTER TABLE "InsightGenerationLock"
ADD CONSTRAINT "InsightGenerationLock_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
