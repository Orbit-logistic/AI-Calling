-- Ensure OrganizationSipTrunk exists when migrating a clean/migration-only database,
-- and add per-trunk configurable RTP port range (e.g. 10000-20000 or 23060-23069).
CREATE TABLE IF NOT EXISTS "OrganizationSipTrunk" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "providerLabel" TEXT NOT NULL,
    "botProvider" TEXT,
    "aiEngineNodeId" TEXT,
    "sttNodeId" TEXT,
    "ttsNodeId" TEXT,
    "inboundExtension" TEXT,
    "audioCodec" TEXT DEFAULT 'PCMU',
    "maxConcurrentCalls" INTEGER NOT NULL DEFAULT 10,
    "techPrefix" TEXT DEFAULT '45454',
    "rtpPortRange" TEXT DEFAULT '10000-20000',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "peerMonitoring" BOOLEAN NOT NULL DEFAULT false,
    "connectionMode" TEXT NOT NULL DEFAULT 'SIP_REGISTER_MODE',
    "encryptedCredentialsJson" TEXT,
    "host" TEXT NOT NULL,
    "port" INTEGER NOT NULL DEFAULT 5060,
    "username" TEXT,
    "encryptedPassword" TEXT,
    "didsJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrganizationSipTrunk_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "OrganizationSipTrunk_organizationId_idx"
ON "OrganizationSipTrunk"("organizationId");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = '"OrganizationSipTrunk"'::regclass
          AND contype = 'f'
    ) THEN
        ALTER TABLE "OrganizationSipTrunk"
        ADD CONSTRAINT "OrganizationSipTrunk_organizationId_fkey"
        FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

ALTER TABLE "OrganizationSipTrunk"
ADD COLUMN IF NOT EXISTS "rtpPortRange" TEXT DEFAULT '10000-20000';
