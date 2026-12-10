-- PIN do vendedor (colunas opcionais ou com valor padrao: nada existente muda)
ALTER TABLE "Salesperson" ADD COLUMN "pinHash" TEXT;
ALTER TABLE "Salesperson" ADD COLUMN "pinFailedAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Salesperson" ADD COLUMN "pinLockedUntil" TIMESTAMP(3);
