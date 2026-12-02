CREATE TABLE IF NOT EXISTS "PendingRegistration" (
    "id" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "website" TEXT NOT NULL,
    "jobTitle" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "pbxProfile" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "activationCodeHash" TEXT,
    "activationCodeExpiresAt" TIMESTAMP(3),
    "activationCodeAttempts" INTEGER NOT NULL DEFAULT 0,
    "activationCodeVerifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PendingRegistration_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "PendingRegistration"
ADD COLUMN IF NOT EXISTS "activationCodeHash" TEXT,
ADD COLUMN IF NOT EXISTS "activationCodeExpiresAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "activationCodeAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "activationCodeVerifiedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "PendingRegistration_email_key"
ON "PendingRegistration"("email");
