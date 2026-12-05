-- Add per-trunk configurable RTP port range (e.g. 10000-20000 or 23060-23069)
ALTER TABLE "OrganizationSipTrunk"
ADD COLUMN IF NOT EXISTS "rtpPortRange" TEXT DEFAULT '10000-20000';
