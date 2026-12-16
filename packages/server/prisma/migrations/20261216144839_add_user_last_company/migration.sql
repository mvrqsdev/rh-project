-- Última empresa escolhida no seletor (#26): o login começa por ela.

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "last_company_id" UUID;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_last_company_id_fkey" FOREIGN KEY ("last_company_id") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
