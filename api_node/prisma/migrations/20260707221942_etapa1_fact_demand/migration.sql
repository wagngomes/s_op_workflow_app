-- ─────────────────────────────────────────────────────────────────────────────
-- FACT_DEMAND — tabela-fato particionada por scenario_id (LIST)
-- Prisma não suporta particionamento — DDL cru necessário
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE fact_demand (
  id            BIGSERIAL,
  scenario_id   UUID           NOT NULL,
  snapshot_id   UUID           NOT NULL,
  item_code     VARCHAR(50)    NOT NULL,
  business_unit VARCHAR(50)    NOT NULL,
  divisao       VARCHAR(50)    NOT NULL,
  centro        VARCHAR(50)    NOT NULL,
  period_date   DATE           NOT NULL,
  quantity      NUMERIC(15, 4) NOT NULL DEFAULT 0,
  value_type    VARCHAR(20)    NOT NULL,
  created_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, scenario_id),
  CONSTRAINT fact_demand_value_type_check
    CHECK (value_type IN ('history','baseline','collaboration','consensus','final','actual')),
  CONSTRAINT fact_demand_unique_grain
    UNIQUE (scenario_id, snapshot_id, item_code, business_unit, divisao, centro, period_date, value_type)
) PARTITION BY LIST (scenario_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- FUNÇÃO: cria partição quando um cenário é criado (idempotente)
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION create_fact_demand_partition(p_scenario_id UUID)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  v_partition_name TEXT;
BEGIN
  v_partition_name := 'fact_demand_' || replace(p_scenario_id::TEXT, '-', '_');

  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relname = v_partition_name AND n.nspname = 'public'
  ) THEN
    EXECUTE format(
      'CREATE TABLE %I PARTITION OF fact_demand FOR VALUES IN (%L)',
      v_partition_name,
      p_scenario_id
    );
  END IF;
END;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- ÍNDICES (herdados pelas partições automaticamente)
-- ─────────────────────────────────────────────────────────────────────────────

CREATE INDEX idx_fact_demand_scenario_snapshot
  ON fact_demand (scenario_id, snapshot_id);

CREATE INDEX idx_fact_demand_scenario_item
  ON fact_demand (scenario_id, item_code);

CREATE INDEX idx_fact_demand_scenario_centro
  ON fact_demand (scenario_id, centro);

CREATE INDEX idx_fact_demand_scenario_period
  ON fact_demand (scenario_id, period_date);

CREATE INDEX idx_fact_demand_scenario_value_type
  ON fact_demand (scenario_id, value_type);

CREATE INDEX idx_fact_demand_dashboard
  ON fact_demand (scenario_id, snapshot_id, value_type, period_date);

-- ─────────────────────────────────────────────────────────────────────────────
-- VIEWS DE ROLLUP — derivam do grão item×BU×divisão×CD
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE VIEW v_rollup_item_bu_div_cd AS
SELECT scenario_id, snapshot_id, item_code, business_unit, divisao, centro,
       period_date, value_type, SUM(quantity) AS quantity
FROM fact_demand
GROUP BY scenario_id, snapshot_id, item_code, business_unit, divisao, centro, period_date, value_type;

CREATE OR REPLACE VIEW v_rollup_item_cd AS
SELECT scenario_id, snapshot_id, item_code, centro,
       period_date, value_type, SUM(quantity) AS quantity
FROM fact_demand
GROUP BY scenario_id, snapshot_id, item_code, centro, period_date, value_type;

CREATE OR REPLACE VIEW v_rollup_item_bu AS
SELECT scenario_id, snapshot_id, item_code, business_unit,
       period_date, value_type, SUM(quantity) AS quantity
FROM fact_demand
GROUP BY scenario_id, snapshot_id, item_code, business_unit, period_date, value_type;

CREATE OR REPLACE VIEW v_rollup_item_cia AS
SELECT scenario_id, snapshot_id, item_code,
       period_date, value_type, SUM(quantity) AS quantity
FROM fact_demand
GROUP BY scenario_id, snapshot_id, item_code, period_date, value_type;

CREATE OR REPLACE VIEW v_rollup_familia_cia AS
SELECT fd.scenario_id, fd.snapshot_id, i.family,
       fd.period_date, fd.value_type, SUM(fd.quantity) AS quantity
FROM fact_demand fd
JOIN items i ON i.code = fd.item_code
GROUP BY fd.scenario_id, fd.snapshot_id, i.family, fd.period_date, fd.value_type;