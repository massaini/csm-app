-- RF32–RF35: disponibilidade do motorista para o dia seguinte e lembrete diário.
-- AlterTable
ALTER TABLE "Configuracao" ADD COLUMN     "lembreteDisponibilidade" VARCHAR(5) NOT NULL DEFAULT '18:00';

-- CreateTable
CREATE TABLE "Disponibilidade" (
    "id" SERIAL NOT NULL,
    "motoristaId" INTEGER NOT NULL,
    "dia" VARCHAR(10) NOT NULL,
    "disponivel" BOOLEAN NOT NULL,
    "galpaoId" INTEGER,
    "motoristaNome" TEXT NOT NULL,
    "galpaoNome" TEXT,
    "respondidaEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadaEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Disponibilidade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LembreteDisponibilidade" (
    "dia" VARCHAR(10) NOT NULL,
    "enviadoEm" TIMESTAMPTZ(3) NOT NULL,
    "enviados" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "LembreteDisponibilidade_pkey" PRIMARY KEY ("dia")
);

-- CreateIndex
CREATE INDEX "Disponibilidade_dia_idx" ON "Disponibilidade"("dia");

-- CreateIndex
CREATE UNIQUE INDEX "Disponibilidade_motoristaId_dia_key" ON "Disponibilidade"("motoristaId", "dia");

-- AddForeignKey
ALTER TABLE "Disponibilidade" ADD CONSTRAINT "Disponibilidade_motoristaId_fkey" FOREIGN KEY ("motoristaId") REFERENCES "Motorista"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Disponibilidade" ADD CONSTRAINT "Disponibilidade_galpaoId_fkey" FOREIGN KEY ("galpaoId") REFERENCES "Galpao"("id") ON DELETE SET NULL ON UPDATE CASCADE;

