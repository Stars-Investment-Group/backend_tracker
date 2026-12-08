-- 1. Ajouter les colonnes
ALTER TABLE "economic_indicators"
ADD COLUMN "vintage_date" DATE,
ADD COLUMN "is_latest" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- 2. Initialiser les millésimes des données existantes
UPDATE "economic_indicators"
SET "vintage_date" = "fetched_at"::date
WHERE "vintage_date" IS NULL;

-- 3. Rendre le millésime obligatoire
ALTER TABLE "economic_indicators"
ALTER COLUMN "vintage_date" SET NOT NULL;

-- 4. Remplacer l'ancienne contrainte unique
DROP INDEX "economic_indicators_provider_dataset_series_code_period_key";

-- 5. Créer la nouvelle contrainte unique
CREATE UNIQUE INDEX "economic_indicators_provider_dataset_series_code_period_vin_key"
ON "economic_indicators" (
  "provider",
  "dataset",
  "series_code",
  "period",
  "vintage_date"
);

-- 6. Créer les index de lecture
CREATE INDEX "idx_indicator_latest"
ON "economic_indicators" (
  "provider",
  "dataset",
  "series_code",
  "period",
  "is_latest"
);

CREATE INDEX "idx_indicator_country_dataset"
ON "economic_indicators" ("country", "dataset");
