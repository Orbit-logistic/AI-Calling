CREATE TABLE "ConciergeKnowledgeEntry" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConciergeKnowledgeEntry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ConciergeKnowledgeEntry_isActive_updatedAt_idx"
ON "ConciergeKnowledgeEntry"("isActive", "updatedAt");

CREATE TABLE "ConciergeProviderConfig" (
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
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConciergeProviderConfig_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ConciergeProviderConfig_category_isActive_isDefault_idx"
ON "ConciergeProviderConfig"("category", "isActive", "isDefault");

CREATE UNIQUE INDEX "ConciergeProviderConfig_category_default_key"
ON "ConciergeProviderConfig"("category")
WHERE "isDefault" = true AND "isActive" = true;
