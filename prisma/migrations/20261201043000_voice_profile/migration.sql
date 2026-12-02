CREATE TABLE IF NOT EXISTS "VoiceProfile" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "voiceId" TEXT,
    "voiceName" TEXT,
    "publicOwnerId" TEXT,
    "previewUrl" TEXT,
    "language" TEXT,
    "gender" TEXT,
    "age" TEXT,
    "category" TEXT,
    "voiceCharacter" TEXT NOT NULL DEFAULT 'professional',
    "expressiveMode" BOOLEAN NOT NULL DEFAULT false,
    "stability" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "similarityBoost" DOUBLE PRECISION NOT NULL DEFAULT 0.75,
    "styleIntensity" DOUBLE PRECISION NOT NULL DEFAULT 0.2,
    "speed" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "selectedAudioTags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "modelId" TEXT NOT NULL DEFAULT 'eleven_multilingual_v2',
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VoiceProfile_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "VoiceProfile"
ALTER COLUMN "updatedBy" TYPE TEXT USING "updatedBy"::text;

CREATE UNIQUE INDEX IF NOT EXISTS "VoiceProfile_organizationId_key" ON "VoiceProfile"("organizationId");
CREATE INDEX IF NOT EXISTS "VoiceProfile_updatedBy_idx" ON "VoiceProfile"("updatedBy");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'VoiceProfile_organizationId_fkey'
          AND conrelid = '"VoiceProfile"'::regclass
    ) THEN
        ALTER TABLE "VoiceProfile"
        ADD CONSTRAINT "VoiceProfile_organizationId_fkey"
        FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'VoiceProfile_updatedBy_fkey'
          AND conrelid = '"VoiceProfile"'::regclass
    ) THEN
        ALTER TABLE "VoiceProfile"
        ADD CONSTRAINT "VoiceProfile_updatedBy_fkey"
        FOREIGN KEY ("updatedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
IF to_regclass('"FeatureConfiguration"') IS NOT NULL THEN
EXECUTE $backfill$
INSERT INTO "VoiceProfile" (
    "id",
    "organizationId",
    "voiceId",
    "voiceName",
    "publicOwnerId",
    "previewUrl",
    "language",
    "gender",
    "age",
    "category",
    "voiceCharacter",
    "expressiveMode",
    "stability",
    "similarityBoost",
    "styleIntensity",
    "speed",
    "selectedAudioTags",
    "modelId",
    "updatedAt"
)
SELECT
    'voice-profile-' || fc."organizationId",
    fc."organizationId",
    NULLIF(profile->'voice'->>'id', ''),
    NULLIF(profile->'voice'->>'name', ''),
    NULLIF(profile->'voice'->>'publicOwnerId', ''),
    NULLIF(profile->'voice'->>'previewUrl', ''),
    NULLIF(profile->'voice'->>'language', ''),
    NULLIF(profile->'voice'->>'gender', ''),
    NULLIF(profile->'voice'->>'age', ''),
    NULLIF(profile->'voice'->>'category', ''),
    COALESCE(NULLIF(profile->>'character', ''), 'professional'),
    COALESCE(profile->>'expressiveMode' = 'true', false),
    CASE WHEN profile->>'stability' ~ '^-?[0-9]+(\.[0-9]+)?$'
        THEN LEAST(1.0, GREATEST(0.0, (profile->>'stability')::double precision))
        ELSE 0.5 END,
    CASE WHEN profile->>'similarityBoost' ~ '^-?[0-9]+(\.[0-9]+)?$'
        THEN LEAST(1.0, GREATEST(0.0, (profile->>'similarityBoost')::double precision))
        ELSE 0.75 END,
    CASE WHEN profile->>'style' ~ '^-?[0-9]+(\.[0-9]+)?$'
        THEN LEAST(1.0, GREATEST(0.0, (profile->>'style')::double precision))
        ELSE 0.2 END,
    1.0,
    CASE WHEN jsonb_typeof(profile->'audioTags') = 'array'
        THEN ARRAY(SELECT jsonb_array_elements_text(profile->'audioTags'))
        ELSE ARRAY[]::TEXT[] END,
    CASE WHEN profile->>'expressiveMode' = 'true'
        THEN 'eleven_v3'
        ELSE 'eleven_multilingual_v2' END,
    fc."updatedAt"
FROM "FeatureConfiguration" AS fc
CROSS JOIN LATERAL (SELECT fc."configData"->'voiceProfile' AS profile) AS saved
WHERE fc."featureKey" = 'TRANSFERS'
  AND jsonb_typeof(fc."configData"->'voiceProfile') = 'object'
ON CONFLICT ("organizationId") DO NOTHING;
$backfill$;
END IF;
END $$;
