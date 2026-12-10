BEGIN;

ALTER TABLE "MemberDocument" ADD COLUMN "data" BYTEA;

CREATE TABLE "MediaBlobChunk" (
    "id" UUID NOT NULL,
    "assetId" UUID NOT NULL,
    "variantName" VARCHAR(80) NOT NULL DEFAULT '',
    "chunkIndex" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    CONSTRAINT "MediaBlobChunk_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MediaBlobChunk_assetId_variantName_chunkIndex_key" ON "MediaBlobChunk"("assetId", "variantName", "chunkIndex");
CREATE INDEX "MediaBlobChunk_assetId_variantName_idx" ON "MediaBlobChunk"("assetId", "variantName");

ALTER TABLE "MediaBlobChunk" ADD CONSTRAINT "MediaBlobChunk_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MediaAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
