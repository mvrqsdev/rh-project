-- CreateTable
CREATE TABLE "document_templates" (
    "id" UUID NOT NULL,
    "company_id" UUID,
    -- Ordem alfabética igual em qualquer servidor, como `companies.name`.
    "name" TEXT COLLATE "pt-BR-x-icu" NOT NULL,
    "name_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "document_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_template_items" (
    "id" UUID NOT NULL,
    "template_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "instruction" TEXT,
    "max_files" INTEGER NOT NULL,

    CONSTRAINT "document_template_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "document_templates_name_idx" ON "document_templates"("name");

-- CreateIndex
CREATE UNIQUE INDEX "document_templates_company_id_name_key_key" ON "document_templates"("company_id", "name_key");

-- CreateIndex
CREATE UNIQUE INDEX "document_templates_global_name_key_key" ON "document_templates"("name_key") WHERE (company_id IS NULL);

-- CreateIndex
CREATE INDEX "document_template_items_template_id_position_idx" ON "document_template_items"("template_id", "position");

-- AddForeignKey
ALTER TABLE "document_templates" ADD CONSTRAINT "document_templates_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_template_items" ADD CONSTRAINT "document_template_items_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "document_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
