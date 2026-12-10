-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "is_active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "logo_key" TEXT;

-- Ordem alfabética em português, sem diferenciar maiúsculas e acentos,
-- igual em qualquer servidor (a collation do banco depende do sistema: no
-- Alpine, en_US.utf8 ordena por bytes). Precisa do PostgreSQL com ICU, o
-- padrão nas imagens oficiais e nos serviços gerenciados (RDS, Neon...).
ALTER TABLE "companies" ALTER COLUMN "name" TYPE TEXT COLLATE "pt-BR-x-icu";

-- CreateIndex
CREATE INDEX "companies_name_idx" ON "companies"("name");

