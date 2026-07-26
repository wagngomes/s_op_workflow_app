-- CreateTable forecast_values: armazena previsão por item×período para exibição no gráfico
CREATE TABLE "forecast_values" (
    "id" TEXT NOT NULL,
    "forecastJobId" TEXT NOT NULL,
    "scenarioId" TEXT NOT NULL,
    "itemCode" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "forecast_values_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "forecast_values_forecastJobId_itemCode_period_key"
    ON "forecast_values"("forecastJobId", "itemCode", "period");

ALTER TABLE "forecast_values" ADD CONSTRAINT "forecast_values_forecastJobId_fkey"
    FOREIGN KEY ("forecastJobId") REFERENCES "forecast_jobs"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
