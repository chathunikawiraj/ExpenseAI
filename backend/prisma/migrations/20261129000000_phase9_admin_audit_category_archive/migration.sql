ALTER TABLE "Category"
ADD COLUMN "deactivatedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Category_active_default_name_unique"
ON "Category" (LOWER("name"))
WHERE "isDefault" = true AND "userId" IS NULL AND "deactivatedAt" IS NULL;

CREATE TABLE "AdminAuditLog" (
    "id" UUID NOT NULL,
    "adminId" UUID NOT NULL,
    "action" VARCHAR(64) NOT NULL,
    "targetId" UUID,
    "result" VARCHAR(16) NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AdminAuditLog_adminId_createdAt_idx"
ON "AdminAuditLog"("adminId", "createdAt");

CREATE INDEX "AdminAuditLog_action_createdAt_idx"
ON "AdminAuditLog"("action", "createdAt");

ALTER TABLE "AdminAuditLog"
ADD CONSTRAINT "AdminAuditLog_adminId_fkey"
FOREIGN KEY ("adminId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
