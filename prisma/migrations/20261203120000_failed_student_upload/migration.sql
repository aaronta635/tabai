-- CreateEnum
CREATE TYPE "FailedUploadReason" AS ENUM ('too_large', 'unsupported_type', 'invalid_token', 'network_aborted', 'storage_error', 'other');

-- CreateEnum
CREATE TYPE "FailedUploadStage" AS ENUM ('sign', 'put', 'complete');

-- CreateTable
CREATE TABLE "FailedStudentUpload" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "studentId" TEXT,
    "teacherId" TEXT,
    "classId" TEXT,
    "pieceCode" TEXT NOT NULL,
    "reason" "FailedUploadReason" NOT NULL,
    "stage" "FailedUploadStage" NOT NULL,
    "kind" "SubmissionKind",
    "fileSizeBytes" INTEGER,
    "contentType" TEXT,
    "deviceFamily" TEXT,
    "mediaId" TEXT,
    "httpStatus" INTEGER,
    "detail" TEXT,

    CONSTRAINT "FailedStudentUpload_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FailedStudentUpload_createdAt_idx" ON "FailedStudentUpload"("createdAt");

-- CreateIndex
CREATE INDEX "FailedStudentUpload_teacherId_createdAt_idx" ON "FailedStudentUpload"("teacherId", "createdAt");

-- CreateIndex
CREATE INDEX "FailedStudentUpload_pieceCode_createdAt_idx" ON "FailedStudentUpload"("pieceCode", "createdAt");

-- Row level security: no client policies; Prisma service role only.
ALTER TABLE "FailedStudentUpload" ENABLE ROW LEVEL SECURITY;