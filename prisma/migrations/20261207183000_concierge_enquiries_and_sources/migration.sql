-- Ensure ConciergeKnowledgeEntry source fields, ConciergeEnquiry, and ConciergeProviderConfig exist idempotently.
CREATE TABLE IF NOT EXISTS "ConciergeKnowledgeEntry" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL DEFAULT 'TEXT',
    "sourceUrl" TEXT,
    "fileName" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConciergeKnowledgeEntry_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "ConciergeKnowledgeEntry"
ADD COLUMN IF NOT EXISTS "sourceType" TEXT NOT NULL DEFAULT 'TEXT',
ADD COLUMN IF NOT EXISTS "sourceUrl" TEXT,
ADD COLUMN IF NOT EXISTS "fileName" TEXT;

CREATE INDEX IF NOT EXISTS "ConciergeKnowledgeEntry_isActive_updatedAt_idx"
ON "ConciergeKnowledgeEntry"("isActive", "updatedAt");

CREATE TABLE IF NOT EXISTS "ConciergeEnquiry" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT,
    "channel" TEXT NOT NULL DEFAULT 'CHAT',
    "language" TEXT NOT NULL DEFAULT 'en',
    "visitorName" TEXT,
    "visitorContact" TEXT,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "engineUsed" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "adminNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConciergeEnquiry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ConciergeEnquiry_status_createdAt_idx"
ON "ConciergeEnquiry"("status", "createdAt");

CREATE INDEX IF NOT EXISTS "ConciergeEnquiry_channel_createdAt_idx"
ON "ConciergeEnquiry"("channel", "createdAt");

CREATE TABLE IF NOT EXISTS "ConciergeProviderConfig" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "providerName" TEXT NOT NULL,
    "baseUrl" TEXT NOT NULL,
    "modelId" TEXT NOT NULL,
    "encryptedApiKey" TEXT NOT NULL,
    "voiceId" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConciergeProviderConfig_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ConciergeProviderConfig_category_isActive_isDefault_idx"
ON "ConciergeProviderConfig"("category", "isActive", "isDefault");

CREATE UNIQUE INDEX IF NOT EXISTS "ConciergeProviderConfig_category_default_key"
ON "ConciergeProviderConfig"("category")
WHERE "isDefault" = true AND "isActive" = true;
