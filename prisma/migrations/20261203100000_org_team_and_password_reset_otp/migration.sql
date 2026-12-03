-- Add colleague/team access fields to User
ALTER TABLE "User"
ADD COLUMN IF NOT EXISTS "jobTitle" TEXT,
ADD COLUMN IF NOT EXISTS "department" TEXT,
ADD COLUMN IF NOT EXISTS "allowedModules" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN IF NOT EXISTS "restrictModules" BOOLEAN NOT NULL DEFAULT false;

-- Add colleague invitation fields to PendingRegistration
ALTER TABLE "PendingRegistration"
ADD COLUMN IF NOT EXISTS "department" TEXT,
ADD COLUMN IF NOT EXISTS "organizationId" TEXT,
ADD COLUMN IF NOT EXISTS "assignedRole" "Role" NOT NULL DEFAULT 'ORGANIZATION_ADMIN',
ADD COLUMN IF NOT EXISTS "allowedModules" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN IF NOT EXISTS "restrictModules" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "invitedById" TEXT;

CREATE INDEX IF NOT EXISTS "PendingRegistration_organizationId_idx"
ON "PendingRegistration"("organizationId");

-- Create PasswordResetOtp table for custom OTP password recovery
CREATE TABLE IF NOT EXISTS "PasswordResetOtp" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "verifiedAt" TIMESTAMP(3),
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetOtp_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PasswordResetOtp_email_idx"
ON "PasswordResetOtp"("email");

CREATE INDEX IF NOT EXISTS "PasswordResetOtp_userId_idx"
ON "PasswordResetOtp"("userId");
