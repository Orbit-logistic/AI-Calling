ALTER TABLE "PendingRegistration"
ADD COLUMN "activationCodeHash" TEXT,
ADD COLUMN "activationCodeExpiresAt" TIMESTAMP(3),
ADD COLUMN "activationCodeAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "activationCodeVerifiedAt" TIMESTAMP(3);
