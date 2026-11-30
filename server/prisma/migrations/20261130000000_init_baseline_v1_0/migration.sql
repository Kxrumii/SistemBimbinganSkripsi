-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'DOSEN', 'MAHASISWA');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "TitleSubmissionStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "SubmissionDecisionType" AS ENUM ('APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "ThesisStage" AS ENUM ('TITLE_APPROVED', 'SUPERVISOR_ASSIGNED', 'GUIDANCE_IN_PROGRESS', 'REVISION_IN_PROGRESS', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ThesisStatus" AS ENUM ('ACTIVE', 'COMPLETED');

-- CreateEnum
CREATE TYPE "GuidanceScheduleStatus" AS ENUM ('PENDING', 'RESCHEDULE_PROPOSED', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "identityNumber" VARCHAR(255),
    "passwordHash" VARCHAR(255) NOT NULL,
    "role" "UserRole" NOT NULL,
    "status" "UserStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthSession" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenId" VARCHAR(255) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TitleSubmission" (
    "id" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "abstract" TEXT,
    "status" "TitleSubmissionStatus" NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TitleSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubmissionDecision" (
    "id" UUID NOT NULL,
    "submissionId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "decision" "SubmissionDecisionType" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubmissionDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Thesis" (
    "id" UUID NOT NULL,
    "sourceSubmissionId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "currentStage" "ThesisStage" NOT NULL,
    "status" "ThesisStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Thesis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupervisorAssignment" (
    "id" UUID NOT NULL,
    "thesisId" UUID NOT NULL,
    "supervisorId" UUID NOT NULL,
    "assignedById" UUID NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "endReason" TEXT,

    CONSTRAINT "SupervisorAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ThesisStageHistory" (
    "id" UUID NOT NULL,
    "thesisId" UUID NOT NULL,
    "actorId" UUID,
    "stage" "ThesisStage" NOT NULL,
    "sourceEvent" VARCHAR(255) NOT NULL,
    "note" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ThesisStageHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GuidanceSchedule" (
    "id" UUID NOT NULL,
    "thesisId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "proposedAt" TIMESTAMP(3),
    "topic" VARCHAR(255) NOT NULL,
    "locationOrLink" VARCHAR(255),
    "status" "GuidanceScheduleStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuidanceSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GuidanceScheduleEvent" (
    "id" UUID NOT NULL,
    "scheduleId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "eventType" VARCHAR(255) NOT NULL,
    "previousStatus" VARCHAR(255),
    "newStatus" VARCHAR(255),
    "reason" TEXT,
    "oldTime" TIMESTAMP(3),
    "proposedTime" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GuidanceScheduleEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Revision" (
    "id" UUID NOT NULL,
    "thesisId" UUID NOT NULL,
    "uploadedById" UUID NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "originalFileName" VARCHAR(255) NOT NULL,
    "storedFileName" VARCHAR(255) NOT NULL,
    "mimeType" VARCHAR(255) NOT NULL,
    "fileSizeBytes" INTEGER NOT NULL,
    "summaryOfChanges" TEXT,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Revision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LecturerNote" (
    "id" UUID NOT NULL,
    "thesisId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "revisionId" UUID,
    "scheduleId" UUID,
    "correctsNoteId" UUID,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LecturerNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_identityNumber_key" ON "User"("identityNumber");

-- CreateIndex
CREATE UNIQUE INDEX "AuthSession_tokenId_key" ON "AuthSession"("tokenId");

-- CreateIndex
CREATE INDEX "AuthSession_userId_idx" ON "AuthSession"("userId");

-- CreateIndex
CREATE INDEX "TitleSubmission_status_createdAt_idx" ON "TitleSubmission"("status", "createdAt");

-- CreateIndex
CREATE INDEX "TitleSubmission_studentId_idx" ON "TitleSubmission"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "TitleSubmission_one_active_per_student" ON "TitleSubmission"("studentId") WHERE (status = ANY (ARRAY['DRAFT'::"TitleSubmissionStatus", 'SUBMITTED'::"TitleSubmissionStatus", 'UNDER_REVIEW'::"TitleSubmissionStatus"]));

-- CreateIndex
CREATE INDEX "SubmissionDecision_submissionId_createdAt_idx" ON "SubmissionDecision"("submissionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Thesis_sourceSubmissionId_key" ON "Thesis"("sourceSubmissionId");

-- CreateIndex
CREATE INDEX "Thesis_studentId_idx" ON "Thesis"("studentId");

-- CreateIndex
CREATE INDEX "Thesis_currentStage_idx" ON "Thesis"("currentStage");

-- CreateIndex
CREATE INDEX "Thesis_status_idx" ON "Thesis"("status");

-- CreateIndex
CREATE INDEX "SupervisorAssignment_supervisorId_endedAt_idx" ON "SupervisorAssignment"("supervisorId", "endedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SupervisorAssignment_one_active_per_thesis" ON "SupervisorAssignment"("thesisId") WHERE ("endedAt" IS NULL);

-- CreateIndex
CREATE INDEX "ThesisStageHistory_thesisId_changedAt_idx" ON "ThesisStageHistory"("thesisId", "changedAt");

-- CreateIndex
CREATE INDEX "GuidanceSchedule_thesisId_scheduledAt_idx" ON "GuidanceSchedule"("thesisId", "scheduledAt");

-- CreateIndex
CREATE INDEX "GuidanceSchedule_status_scheduledAt_idx" ON "GuidanceSchedule"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "GuidanceScheduleEvent_scheduleId_createdAt_idx" ON "GuidanceScheduleEvent"("scheduleId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Revision_storedFileName_key" ON "Revision"("storedFileName");

-- CreateIndex
CREATE UNIQUE INDEX "Revision_thesisId_versionNumber_key" ON "Revision"("thesisId", "versionNumber");

-- CreateIndex
CREATE INDEX "LecturerNote_thesisId_createdAt_idx" ON "LecturerNote"("thesisId", "createdAt");

-- AddForeignKey
ALTER TABLE "AuthSession" ADD CONSTRAINT "AuthSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TitleSubmission" ADD CONSTRAINT "TitleSubmission_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubmissionDecision" ADD CONSTRAINT "SubmissionDecision_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "TitleSubmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubmissionDecision" ADD CONSTRAINT "SubmissionDecision_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Thesis" ADD CONSTRAINT "Thesis_sourceSubmissionId_fkey" FOREIGN KEY ("sourceSubmissionId") REFERENCES "TitleSubmission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Thesis" ADD CONSTRAINT "Thesis_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupervisorAssignment" ADD CONSTRAINT "SupervisorAssignment_thesisId_fkey" FOREIGN KEY ("thesisId") REFERENCES "Thesis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupervisorAssignment" ADD CONSTRAINT "SupervisorAssignment_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupervisorAssignment" ADD CONSTRAINT "SupervisorAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ThesisStageHistory" ADD CONSTRAINT "ThesisStageHistory_thesisId_fkey" FOREIGN KEY ("thesisId") REFERENCES "Thesis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ThesisStageHistory" ADD CONSTRAINT "ThesisStageHistory_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuidanceSchedule" ADD CONSTRAINT "GuidanceSchedule_thesisId_fkey" FOREIGN KEY ("thesisId") REFERENCES "Thesis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuidanceSchedule" ADD CONSTRAINT "GuidanceSchedule_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuidanceScheduleEvent" ADD CONSTRAINT "GuidanceScheduleEvent_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "GuidanceSchedule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuidanceScheduleEvent" ADD CONSTRAINT "GuidanceScheduleEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Revision" ADD CONSTRAINT "Revision_thesisId_fkey" FOREIGN KEY ("thesisId") REFERENCES "Thesis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Revision" ADD CONSTRAINT "Revision_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LecturerNote" ADD CONSTRAINT "LecturerNote_thesisId_fkey" FOREIGN KEY ("thesisId") REFERENCES "Thesis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LecturerNote" ADD CONSTRAINT "LecturerNote_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LecturerNote" ADD CONSTRAINT "LecturerNote_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "Revision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LecturerNote" ADD CONSTRAINT "LecturerNote_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "GuidanceSchedule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LecturerNote" ADD CONSTRAINT "LecturerNote_correctsNoteId_fkey" FOREIGN KEY ("correctsNoteId") REFERENCES "LecturerNote"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK constraint ditulis manual karena belum didukung schema Prisma.
-- Rujukan: database/erd.md (bagian "Check constraint") dan CLR-006 di docs/design/change-register.md.

-- AddCheckConstraint
ALTER TABLE "Revision"
  ADD CONSTRAINT "Revision_fileSizeBytes_range"
  CHECK ("fileSizeBytes" BETWEEN 1 AND 10485760);

-- AddCheckConstraint
ALTER TABLE "Revision"
  ADD CONSTRAINT "Revision_versionNumber_positive"
  CHECK ("versionNumber" >= 1);

-- AddCheckConstraint
ALTER TABLE "LecturerNote"
  ADD CONSTRAINT "LecturerNote_not_self_correction"
  CHECK ("correctsNoteId" IS NULL OR "correctsNoteId" <> "id");

-- AddCheckConstraint
ALTER TABLE "GuidanceScheduleEvent"
  ADD CONSTRAINT "GuidanceScheduleEvent_eventType_allowed"
  CHECK ("eventType" IN ('CREATED', 'CONFIRMED', 'REJECTED', 'RESCHEDULE_PROPOSED', 'RESCHEDULE_ACCEPTED', 'RESCHEDULE_DECLINED', 'CANCELLED', 'COMPLETED'));

-- AddCheckConstraint
ALTER TABLE "GuidanceScheduleEvent"
  ADD CONSTRAINT "GuidanceScheduleEvent_status_values_allowed"
  CHECK (
    ("previousStatus" IS NULL OR "previousStatus" IN ('PENDING', 'RESCHEDULE_PROPOSED', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED'))
    AND ("newStatus" IS NULL OR "newStatus" IN ('PENDING', 'RESCHEDULE_PROPOSED', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED'))
  );

-- AddCheckConstraint
ALTER TABLE "ThesisStageHistory"
  ADD CONSTRAINT "ThesisStageHistory_sourceEvent_allowed"
  CHECK ("sourceEvent" IN ('TITLE_APPROVED', 'SUPERVISOR_ASSIGNED', 'FIRST_GUIDANCE_COMPLETED', 'FIRST_REVISION_UPLOADED', 'THESIS_COMPLETED'));
