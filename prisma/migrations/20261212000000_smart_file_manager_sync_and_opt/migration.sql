BEGIN;

ALTER TABLE "MediaAsset"
  ADD COLUMN "width" INTEGER,
  ADD COLUMN "height" INTEGER,
  ADD COLUMN "contentRevision" INTEGER NOT NULL DEFAULT 1;

CREATE TABLE "SyncRevision" (
  "scope" VARCHAR(120) NOT NULL,
  "revision" BIGINT NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SyncRevision_pkey" PRIMARY KEY ("scope")
);

CREATE TABLE "MediaOptDraft" (
  "id" UUID NOT NULL,
  "assetId" UUID NOT NULL,
  "actorId" UUID NOT NULL,
  "sourceChecksum" CHAR(64),
  "optionsHash" CHAR(64) NOT NULL,
  "filename" VARCHAR(255) NOT NULL,
  "contentType" VARCHAR(127) NOT NULL,
  "width" INTEGER NOT NULL,
  "height" INTEGER NOT NULL,
  "byteSize" BIGINT NOT NULL,
  "digest" CHAR(64) NOT NULL,
  "appliedMode" VARCHAR(16),
  "resultAssetId" UUID,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MediaOptDraft_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MediaOptDraft_assetId_actorId_optionsHash_idx" ON "MediaOptDraft"("assetId", "actorId", "optionsHash");
CREATE INDEX "MediaOptDraft_expiresAt_idx" ON "MediaOptDraft"("expiresAt");
ALTER TABLE "MediaOptDraft" ADD CONSTRAINT "MediaOptDraft_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MediaAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "MediaOptDraftChunk" (
  "id" UUID NOT NULL,
  "draftId" UUID NOT NULL,
  "chunkIndex" INTEGER NOT NULL,
  "data" BYTEA NOT NULL,
  CONSTRAINT "MediaOptDraftChunk_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MediaOptDraftChunk_draftId_chunkIndex_key" ON "MediaOptDraftChunk"("draftId", "chunkIndex");
ALTER TABLE "MediaOptDraftChunk" ADD CONSTRAINT "MediaOptDraftChunk_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "MediaOptDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
