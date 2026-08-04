-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "availableLanguages" TEXT[] DEFAULT ARRAY[]::TEXT[];
