-- RF32-CA6: resposta enviada depois do prazo (até 4 h após a virada), destacada no painel.
-- AlterTable
ALTER TABLE "Disponibilidade" ADD COLUMN     "foraDoPrazo" BOOLEAN NOT NULL DEFAULT false;

