-- CreateTable: expense_categories
CREATE TABLE "expense_categories" (
    "id"        TEXT        NOT NULL,
    "name"      TEXT        NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT "expense_categories_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "expense_categories_name_key" ON "expense_categories" ("name");

-- CreateTable: expenses
CREATE TABLE "expenses" (
    "id"          TEXT           NOT NULL,
    "categoryId"  TEXT           NOT NULL,
    "amount"      DECIMAL(12, 2) NOT NULL,
    "date"        DATE           NOT NULL,
    "purpose"     TEXT           NOT NULL,
    "location"    TEXT,
    "createdById" TEXT           NOT NULL,
    "createdAt"   TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    "updatedAt"   TIMESTAMPTZ    NOT NULL,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "expenses_date_idx"       ON "expenses" ("date");
CREATE INDEX "expenses_categoryId_idx" ON "expenses" ("categoryId");

-- CreateTable: expense_bills
CREATE TABLE "expense_bills" (
    "expenseId"   TEXT        NOT NULL,
    "fileName"    TEXT        NOT NULL,
    "contentType" TEXT        NOT NULL,
    "size"        INTEGER     NOT NULL,
    "data"        BYTEA       NOT NULL,
    "uploadedAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT "expense_bills_pkey" PRIMARY KEY ("expenseId")
);

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_categoryId_fkey"
    FOREIGN KEY ("categoryId") REFERENCES "expense_categories"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "expenses" ADD CONSTRAINT "expenses_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "organizers"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "expense_bills" ADD CONSTRAINT "expense_bills_expenseId_fkey"
    FOREIGN KEY ("expenseId") REFERENCES "expenses"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
