-- AlterTable: members.location (where the member lives now; optional)
ALTER TABLE "members" ADD COLUMN "location" TEXT;

CREATE INDEX "members_location_idx" ON "members" ("location");
