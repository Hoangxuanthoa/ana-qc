-- AlterTable
ALTER TABLE "qc_customers" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "aqlCr" DOUBLE PRECISION,
ADD COLUMN     "aqlLevel" TEXT,
ADD COLUMN     "aqlMa" DOUBLE PRECISION,
ADD COLUMN     "aqlMi" DOUBLE PRECISION,
ADD COLUMN     "isNew" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "qc_defect_types" ADD COLUMN     "isNew" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "qc_inspections" ADD COLUMN     "aqlCr" DOUBLE PRECISION,
ADD COLUMN     "aqlLevel" TEXT,
ADD COLUMN     "aqlMa" DOUBLE PRECISION,
ADD COLUMN     "aqlMi" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "qc_suppliers" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "isNew" BOOLEAN NOT NULL DEFAULT false;

