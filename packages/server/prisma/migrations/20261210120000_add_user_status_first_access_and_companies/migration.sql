-- CreateEnum
CREATE TYPE "user_status" AS ENUM ('PENDING_FIRST_ACCESS', 'ACTIVE', 'INACTIVE');

-- AlterTable
-- `status` substitui `is_active`. Os usuários que já existem (o admin do
-- seed) ganham o status a partir de `is_active` e da senha: sem senha, ainda
-- não fizeram o primeiro acesso.
ALTER TABLE "users" ADD COLUMN     "first_access_token_expires_at" TIMESTAMP(3),
ADD COLUMN     "first_access_token_hash" TEXT,
ADD COLUMN     "status" "user_status";

UPDATE "users" SET "status" = CASE
    WHEN NOT "is_active" THEN 'INACTIVE'::"user_status"
    WHEN "password_hash" IS NULL THEN 'PENDING_FIRST_ACCESS'::"user_status"
    ELSE 'ACTIVE'::"user_status"
END;

ALTER TABLE "users" ALTER COLUMN "status" SET NOT NULL,
DROP COLUMN "is_active";

-- CreateTable
CREATE TABLE "user_companies" (
    "user_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,

    CONSTRAINT "user_companies_pkey" PRIMARY KEY ("user_id","company_id")
);

-- CreateIndex
CREATE INDEX "user_companies_company_id_idx" ON "user_companies"("company_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_first_access_token_hash_key" ON "users"("first_access_token_hash");

-- CreateIndex
CREATE INDEX "users_name_idx" ON "users"("name");

-- AddForeignKey
ALTER TABLE "user_companies" ADD CONSTRAINT "user_companies_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_companies" ADD CONSTRAINT "user_companies_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
