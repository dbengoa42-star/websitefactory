-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "IntegrationProvider" ADD VALUE 'PEXELS';
ALTER TYPE "IntegrationProvider" ADD VALUE 'GEMINI';

-- AlterTable
ALTER TABLE "Site" ADD COLUMN     "imageMode" TEXT NOT NULL DEFAULT 'free';

-- CreateTable
CREATE TABLE "NicheStudy" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "interests" TEXT NOT NULL DEFAULT '',
    "candidates" TEXT[],
    "language" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "avoidSensitive" BOOLEAN NOT NULL DEFAULT true,
    "status" "TaskStatus" NOT NULL DEFAULT 'PENDING',
    "error" TEXT,
    "report" JSONB,
    "metrics" JSONB NOT NULL DEFAULT '[]',
    "sources" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NicheStudy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NicheStudy_workspaceId_createdAt_idx" ON "NicheStudy"("workspaceId", "createdAt");

-- AddForeignKey
ALTER TABLE "NicheStudy" ADD CONSTRAINT "NicheStudy_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

