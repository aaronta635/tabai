-- AlterTable
ALTER TABLE "FailedStudentUpload" DROP COLUMN IF EXISTS "detail";

-- AlterTable
ALTER TABLE "FailedStudentUpload" ADD COLUMN "clientReportId" TEXT;
ALTER TABLE "FailedStudentUpload" ADD COLUMN "storageCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "FailedStudentUpload_clientReportId_key" ON "FailedStudentUpload"("clientReportId");

-- CreateIndex
CREATE INDEX "FailedStudentUpload_studentId_createdAt_idx" ON "FailedStudentUpload"("studentId", "createdAt");