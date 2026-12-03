BEGIN;

CREATE TYPE "ProjectKind" AS ENUM ('GENERAL', 'MEDICAL_SUPPORT');

ALTER TABLE "Project"
  ADD COLUMN "kind" "ProjectKind" NOT NULL DEFAULT 'GENERAL',
  ADD COLUMN "acceptingApplications" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "coverId" UUID;
ALTER TABLE "Project" ADD CONSTRAINT "Project_coverId_fkey"
  FOREIGN KEY ("coverId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Project_status_title_id_idx" ON "Project"("status", "title", "id");
CREATE INDEX "Project_coverId_idx" ON "Project"("coverId");

CREATE TABLE "ProjectImage" (
    "projectId" UUID NOT NULL,
    "assetId" UUID NOT NULL,
    "position" INTEGER NOT NULL CHECK ("position" >= 0),
    CONSTRAINT "ProjectImage_pkey" PRIMARY KEY ("projectId", "assetId"),
    CONSTRAINT "ProjectImage_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProjectImage_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ProjectImage_projectId_position_key" ON "ProjectImage"("projectId", "position");
CREATE INDEX "ProjectImage_assetId_idx" ON "ProjectImage"("assetId");

CREATE TABLE "ProjectAlbum" (
    "projectId" UUID NOT NULL,
    "albumId" UUID NOT NULL,
    "position" INTEGER NOT NULL CHECK ("position" >= 0),
    CONSTRAINT "ProjectAlbum_pkey" PRIMARY KEY ("projectId", "albumId"),
    CONSTRAINT "ProjectAlbum_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProjectAlbum_albumId_fkey" FOREIGN KEY ("albumId") REFERENCES "Album"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ProjectAlbum_projectId_position_key" ON "ProjectAlbum"("projectId", "position");
CREATE INDEX "ProjectAlbum_albumId_idx" ON "ProjectAlbum"("albumId");

COMMIT;
