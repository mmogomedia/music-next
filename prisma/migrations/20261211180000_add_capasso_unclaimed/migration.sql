-- CreateEnum
CREATE TYPE "CapassoReleaseStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CapassoList" AS ENUM ('ONI_TOP80K', 'BROADCAST_NO_INFO');

-- CreateTable
CREATE TABLE "capasso_releases" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "distributionLabel" TEXT NOT NULL DEFAULT '',
    "cutoffDate" DATE NOT NULL,
    "status" "CapassoReleaseStatus" NOT NULL DEFAULT 'DRAFT',
    "oniCount" INTEGER NOT NULL DEFAULT 0,
    "broadcastCount" INTEGER NOT NULL DEFAULT 0,
    "uploadedById" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "capasso_releases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "capasso_works" (
    "id" TEXT NOT NULL,
    "releaseId" TEXT NOT NULL,
    "list" "CapassoList" NOT NULL,
    "rank" INTEGER,
    "oniCode" TEXT,
    "title" TEXT NOT NULL,
    "titleFromDate" BOOLEAN NOT NULL DEFAULT false,
    "subtitle" TEXT,
    "performer" TEXT,
    "writers" TEXT,
    "isrc" TEXT,
    "firstInformedDate" DATE,
    "broadcastDate" DATE,
    "tapeNumber" TEXT,
    "channel" TEXT,
    "period" TEXT,
    "publishers" TEXT,
    "durationSeconds" INTEGER,
    "sheetName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "capasso_works_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "capasso_watchlists" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "terms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastCheckedReleaseId" TEXT,
    "lastCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "capasso_watchlists_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "capasso_releases_status_publishedAt_idx" ON "capasso_releases"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "capasso_works_releaseId_list_idx" ON "capasso_works"("releaseId", "list");

-- CreateIndex
CREATE INDEX "capasso_works_isrc_idx" ON "capasso_works"("isrc");

-- CreateIndex
CREATE UNIQUE INDEX "capasso_watchlists_userId_key" ON "capasso_watchlists"("userId");

-- AddForeignKey
ALTER TABLE "capasso_releases" ADD CONSTRAINT "capasso_releases_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "capasso_works" ADD CONSTRAINT "capasso_works_releaseId_fkey" FOREIGN KEY ("releaseId") REFERENCES "capasso_releases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "capasso_watchlists" ADD CONSTRAINT "capasso_watchlists_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

