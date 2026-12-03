-- Store client-reported failure time for display; createdAt stays server insert time for caps and retention.
ALTER TABLE "FailedStudentUpload" ADD COLUMN "clientFailedAt" TIMESTAMP(3);