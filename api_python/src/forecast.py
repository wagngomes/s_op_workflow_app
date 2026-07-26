import io
import time
import logging
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
from autots import AutoTS

logger = logging.getLogger("worker_python.forecast")

AUTOTS_VERSION = "0.6.17"
BATCH_SIZE = 150


def _run_batch(df_wide: pd.DataFrame, params: dict) -> tuple[pd.DataFrame, dict]:
    """Roda AutoTS em um lote. Retorna (forecast_df, per_item_stats)."""
    model = AutoTS(
        forecast_length=params["forecast_length"],
        frequency="MS",
        model_list=params["model_list"],
        num_validations=params.get("num_validations", 2),
        no_negatives=True,
        max_generations=5,
        verbose=0,
    )
    model.fit(df_wide)
    prediction = model.predict()
    forecast_df = prediction.forecast

    best_model_name = "Unknown"
    try:
        best_model_name = str(model.best_model["Model"].iloc[0])
    except Exception:
        pass

    per_item: dict = {}
    for item in df_wide.columns:
        item_str = str(item)
        smape_val = None
        try:
            # AutoTS expõe per-series scores em algumas versões
            if hasattr(model, "best_model_per_series_score"):
                scores = model.best_model_per_series_score
                if item_str in scores:
                    smape_val = float(scores[item_str])
        except Exception:
            pass

        per_item[item_str] = {
            "model_used": best_model_name,
            "smape": smape_val,
            "mape": None,
            "mae": None,
            "series_length": int(df_wide[item].notna().sum()),
            "had_error": False,
            "error_message": None,
        }

    return forecast_df, per_item


def run_forecast(file_key: str, scenario_id: str, job_id: str, params: dict, download_fn, upload_fn) -> dict:
    """
    Orquestra o forecast completo.
    Retorna dict com run_stats, item_stats e forecast_file_key.
    """
    t0 = time.time()

    # 1. Lê histórico do Minio
    csv_buf = download_fn(file_key)
    df = pd.read_csv(csv_buf)
    df["period"] = pd.to_datetime(df["period"])

    # 2. Aplica janela de histórico (se configurado)
    history_months = params.get("history_months")
    if history_months:
        cutoff = pd.Timestamp.now(tz=None) - pd.DateOffset(months=int(history_months))
        df = df[df["period"] >= cutoff]

    if df.empty:
        raise ValueError("Histórico vazio após aplicar filtro de janela temporal.")

    # 3. Pivota para formato wide (datas × itens)
    df_wide = df.pivot_table(index="period", columns="item_code", values="quantity", aggfunc="sum", fill_value=0)
    # to_timestamp() sem arg usa início do período (1º do mês) → alinha com asfreq("MS")
    df_wide.index = pd.DatetimeIndex(df_wide.index).to_period("M").to_timestamp()
    df_wide = df_wide.sort_index().asfreq("MS", fill_value=0)

    all_items = list(df_wide.columns)
    total_items = len(all_items)
    logger.info("[forecast] %d itens, %d períodos", total_items, len(df_wide))

    # 4. Processa em lotes
    all_forecasts: list[pd.DataFrame] = []
    all_per_item: dict = {}
    items_failed = 0

    for batch_start in range(0, total_items, BATCH_SIZE):
        batch_items = all_items[batch_start: batch_start + BATCH_SIZE]
        batch_df = df_wide[batch_items]
        logger.info("[forecast] Lote %d–%d / %d", batch_start + 1, batch_start + len(batch_items), total_items)

        try:
            forecast_df, per_item = _run_batch(batch_df, params)
            all_forecasts.append(forecast_df)
            all_per_item.update(per_item)
        except Exception as e:
            logger.error("[forecast] Erro no lote %d–%d: %s", batch_start + 1, batch_start + len(batch_items), e)
            items_failed += len(batch_items)
            for item in batch_items:
                all_per_item[str(item)] = {
                    "model_used": "ERROR",
                    "smape": None, "mape": None, "mae": None,
                    "series_length": 0,
                    "had_error": True,
                    "error_message": str(e)[:500],
                }

    if not all_forecasts:
        raise ValueError("Todos os lotes falharam — nenhuma previsão gerada.")

    # 5. Consolida e salva parquet no Minio
    full_forecast = pd.concat(all_forecasts, axis=1)
    full_forecast.index = full_forecast.index.strftime("%Y-%m")

    buf = io.BytesIO()
    table = pa.Table.from_pandas(full_forecast.reset_index().rename(columns={"index": "period"}))
    pq.write_table(table, buf)
    forecast_file_key = f"scenarios/{scenario_id}/jobs/{job_id}/forecast.parquet"
    upload_fn(forecast_file_key, buf)

    # 6. Extrai valores previstos por item×período para persistência no banco
    forecast_values: list[tuple[str, str, float]] = []
    for col in full_forecast.columns:
        item_code = str(col)
        for period, qty in full_forecast[col].items():
            forecast_values.append((item_code, str(period), max(0.0, float(qty))))

    elapsed = time.time() - t0
    items_ok = total_items - items_failed

    run_stats = {
        "total_items": total_items,
        "items_ok": items_ok,
        "items_failed": items_failed,
        "processing_seconds": round(elapsed, 2),
        "forecast_length": int(params["forecast_length"]),
        "autots_version": AUTOTS_VERSION,
    }

    item_stats = [
        {"item_code": k, **v}
        for k, v in all_per_item.items()
    ]

    logger.info(
        "[forecast] Concluído em %.1fs — %d ok / %d erros",
        elapsed, items_ok, items_failed,
    )

    return {
        "run_stats": run_stats,
        "item_stats": item_stats,
        "forecast_values": forecast_values,
        "forecast_file_key": forecast_file_key,
    }
