-- CreateEnum
CREATE TYPE "qc_role" AS ENUM ('QC', 'MANAGER', 'ADMIN');

-- CreateEnum
CREATE TYPE "qc_severity" AS ENUM ('CR', 'MA', 'MI');

-- CreateEnum
CREATE TYPE "qc_inspection_type" AS ENUM ('INLINE', 'FINAL', 'LOADING');

-- CreateEnum
CREATE TYPE "qc_status" AS ENUM ('DRAFT', 'DONE');

-- CreateEnum
CREATE TYPE "qc_result" AS ENUM ('PASS', 'FAIL', 'PENDING');

-- CreateEnum
CREATE TYPE "qc_lang" AS ENUM ('VI', 'EN');

-- CreateTable
CREATE TABLE "qc_users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" "qc_role" NOT NULL DEFAULT 'QC',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "erpRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qc_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qc_customers" (
    "id" UUID NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "sales" TEXT,
    "erpRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qc_customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qc_suppliers" (
    "id" UUID NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "erpRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qc_suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qc_defect_types" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "nameVi" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "severity" "qc_severity" NOT NULL,
    "groupName" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "erpRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qc_defect_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qc_inspections" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "type" "qc_inspection_type" NOT NULL,
    "status" "qc_status" NOT NULL DEFAULT 'DRAFT',
    "customerId" UUID,
    "orderNo" TEXT,
    "piNo" TEXT,
    "inspectionDate" DATE NOT NULL,
    "inspectorIds" UUID[],
    "totalQty" INTEGER,
    "packedPct" DECIMAL(5,2),
    "resultAuto" "qc_result",
    "resultOverride" "qc_result",
    "remarksVi" TEXT,
    "remarksEn" TEXT,
    "tbdhRef" TEXT,
    "erpRef" TEXT,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "qc_inspections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qc_inspection_items" (
    "id" UUID NOT NULL,
    "inspectionId" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "itemNo" TEXT NOT NULL,
    "description" TEXT,
    "lotQty" INTEGER,
    "supplierId" UUID,
    "cartonSize" TEXT,
    "sampleCartons" INTEGER,
    "noteVi" TEXT,
    "noteEn" TEXT,
    "erpRef" TEXT,
    "sampleSize" INTEGER,
    "allowCr" INTEGER,
    "allowMa" INTEGER,
    "allowMi" INTEGER,
    "foundCr" INTEGER NOT NULL DEFAULT 0,
    "foundMa" INTEGER NOT NULL DEFAULT 0,
    "foundMi" INTEGER NOT NULL DEFAULT 0,
    "result" "qc_result",

    CONSTRAINT "qc_inspection_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qc_item_defects" (
    "id" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "defectTypeId" UUID,
    "code" TEXT,
    "nameVi" TEXT,
    "nameEn" TEXT,
    "severity" "qc_severity",
    "qty" INTEGER NOT NULL DEFAULT 1,
    "noteVi" TEXT,
    "noteEn" TEXT,

    CONSTRAINT "qc_item_defects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qc_photos" (
    "id" UUID NOT NULL,
    "inspectionId" UUID NOT NULL,
    "itemId" UUID,
    "defectId" UUID,
    "groupKey" TEXT NOT NULL,
    "slot" INTEGER,
    "labelVi" TEXT,
    "labelEn" TEXT,
    "r2Key" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "bytes" INTEGER,
    "takenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qc_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qc_reports" (
    "id" UUID NOT NULL,
    "inspectionId" UUID NOT NULL,
    "lang" "qc_lang" NOT NULL,
    "r2Key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qc_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qc_glossary" (
    "id" UUID NOT NULL,
    "vi" TEXT NOT NULL,
    "en" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qc_glossary_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "qc_users_email_key" ON "qc_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "qc_customers_code_key" ON "qc_customers"("code");

-- CreateIndex
CREATE INDEX "qc_customers_name_idx" ON "qc_customers"("name");

-- CreateIndex
CREATE UNIQUE INDEX "qc_suppliers_code_key" ON "qc_suppliers"("code");

-- CreateIndex
CREATE INDEX "qc_suppliers_name_idx" ON "qc_suppliers"("name");

-- CreateIndex
CREATE UNIQUE INDEX "qc_defect_types_code_key" ON "qc_defect_types"("code");

-- CreateIndex
CREATE UNIQUE INDEX "qc_inspections_code_key" ON "qc_inspections"("code");

-- CreateIndex
CREATE INDEX "qc_inspections_customerId_idx" ON "qc_inspections"("customerId");

-- CreateIndex
CREATE INDEX "qc_inspections_orderNo_idx" ON "qc_inspections"("orderNo");

-- CreateIndex
CREATE INDEX "qc_inspections_inspectionDate_idx" ON "qc_inspections"("inspectionDate");

-- CreateIndex
CREATE INDEX "qc_inspections_createdById_idx" ON "qc_inspections"("createdById");

-- CreateIndex
CREATE UNIQUE INDEX "qc_inspection_items_inspectionId_seq_key" ON "qc_inspection_items"("inspectionId", "seq");

-- CreateIndex
CREATE INDEX "qc_item_defects_itemId_idx" ON "qc_item_defects"("itemId");

-- CreateIndex
CREATE INDEX "qc_photos_inspectionId_idx" ON "qc_photos"("inspectionId");

-- CreateIndex
CREATE UNIQUE INDEX "qc_reports_inspectionId_lang_key" ON "qc_reports"("inspectionId", "lang");

-- CreateIndex
CREATE UNIQUE INDEX "qc_glossary_vi_key" ON "qc_glossary"("vi");

-- AddForeignKey
ALTER TABLE "qc_inspections" ADD CONSTRAINT "qc_inspections_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "qc_customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qc_inspections" ADD CONSTRAINT "qc_inspections_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "qc_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qc_inspection_items" ADD CONSTRAINT "qc_inspection_items_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "qc_inspections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qc_inspection_items" ADD CONSTRAINT "qc_inspection_items_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "qc_suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qc_item_defects" ADD CONSTRAINT "qc_item_defects_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "qc_inspection_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qc_item_defects" ADD CONSTRAINT "qc_item_defects_defectTypeId_fkey" FOREIGN KEY ("defectTypeId") REFERENCES "qc_defect_types"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qc_photos" ADD CONSTRAINT "qc_photos_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "qc_inspections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qc_photos" ADD CONSTRAINT "qc_photos_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "qc_inspection_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qc_photos" ADD CONSTRAINT "qc_photos_defectId_fkey" FOREIGN KEY ("defectId") REFERENCES "qc_item_defects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qc_reports" ADD CONSTRAINT "qc_reports_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "qc_inspections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
