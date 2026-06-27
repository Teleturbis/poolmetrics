-- CreateEnum
CREATE TYPE "ChemicalType" AS ENUM ('PH_MINUS', 'PH_PLUS', 'CHLORINE', 'FLOCCULANT', 'ALGAECIDE', 'OTHER');

-- CreateTable
CREATE TABLE "PoolSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "volumeM3" DOUBLE PRECISION NOT NULL,
    "targetPh" DOUBLE PRECISION NOT NULL DEFAULT 7.2,
    "targetChlorine" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PoolSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PoolLog" (
    "id" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ph" DOUBLE PRECISION NOT NULL,
    "chlorine" DOUBLE PRECISION NOT NULL,
    "temperature" DOUBLE PRECISION,
    "cloudy" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,

    CONSTRAINT "PoolLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Chemical" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "ChemicalType" NOT NULL,
    "currentStock" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "capacity" DOUBLE PRECISION NOT NULL,
    "dosePerM3" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Chemical_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChemicalDose" (
    "id" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "chemicalId" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "notes" TEXT,

    CONSTRAINT "ChemicalDose_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "ChemicalDose" ADD CONSTRAINT "ChemicalDose_chemicalId_fkey" FOREIGN KEY ("chemicalId") REFERENCES "Chemical"("id") ON DELETE CASCADE ON UPDATE CASCADE;
