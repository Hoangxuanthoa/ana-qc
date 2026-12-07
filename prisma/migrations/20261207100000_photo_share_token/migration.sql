-- AlterTable
ALTER TABLE "qc_photos" ADD COLUMN     "shareToken" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "qc_photos_shareToken_key" ON "qc_photos"("shareToken");

