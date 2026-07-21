-- Add FORECAST_ERROR to ScenarioStatus enum
ALTER TYPE "ScenarioStatus" ADD VALUE 'FORECAST_ERROR';

-- Add params and historyFileKey to ForecastJob
ALTER TABLE "forecast_jobs" ADD COLUMN "params" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "forecast_jobs" ADD COLUMN "history_file_key" TEXT;
