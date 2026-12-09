-- Link fixo por vendedor (coluna opcional: nada existente muda)
ALTER TABLE "Salesperson" ADD COLUMN "accessToken" TEXT;
CREATE UNIQUE INDEX "Salesperson_accessToken_key" ON "Salesperson"("accessToken");
