import json
import logging
import pika

from .db import acquire_job_lock, save_forecast_results, save_forecast_error
from .storage import download_csv, upload_parquet
from .forecast import run_forecast

logger = logging.getLogger("worker_python.consumer")


def handle_forecast_job(
    channel: pika.adapters.blocking_connection.BlockingChannel,
    method: pika.spec.Basic.Deliver,
    _properties: pika.spec.BasicProperties,
    body: bytes,
) -> None:
    try:
        msg = json.loads(body)
    except Exception:
        logger.error("[consumer] Mensagem inválida, descartando: %s", body[:200])
        channel.basic_ack(delivery_tag=method.delivery_tag)
        return

    job_id = msg.get("job_id", "")
    scenario_id = msg.get("scenario_id", "")
    file_key = msg.get("file_key", "")
    params = msg.get("params", {})

    logger.info("[consumer] Recebido job_id=%s scenario_id=%s", job_id, scenario_id)

    if not job_id or not scenario_id or not file_key:
        logger.error("[consumer] Mensagem sem campos obrigatórios, descartando.")
        channel.basic_ack(delivery_tag=method.delivery_tag)
        return

    # SELECT FOR UPDATE SKIP LOCKED — garante idempotência
    status = acquire_job_lock(job_id)
    if status is None:
        # Outra instância tem o lock — não reprocessar
        logger.info("[consumer] Job %s bloqueado por outra instância, ignorando.", job_id)
        channel.basic_ack(delivery_tag=method.delivery_tag)
        return
    if status in ("RUNNING", "DONE", "FAILED"):
        logger.info("[consumer] Job %s já está em status '%s', ignorando.", job_id, status)
        channel.basic_ack(delivery_tag=method.delivery_tag)
        return

    # Processa
    try:
        result = run_forecast(
            file_key=file_key,
            scenario_id=scenario_id,
            job_id=job_id,
            params=params,
            download_fn=download_csv,
            upload_fn=upload_parquet,
        )
        save_forecast_results(
            job_id=job_id,
            scenario_id=scenario_id,
            run_stats=result["run_stats"],
            item_stats=result["item_stats"],
            forecast_values=result.get("forecast_values"),
        )
        logger.info("[consumer] Job %s concluído com sucesso.", job_id)
    except Exception as exc:
        logger.exception("[consumer] Job %s falhou: %s", job_id, exc)
        try:
            save_forecast_error(job_id, scenario_id, str(exc))
        except Exception as db_exc:
            logger.error("[consumer] Falha ao salvar erro no DB: %s", db_exc)

    # Sempre ack — evita loop infinito; retries são responsabilidade da DLQ
    channel.basic_ack(delivery_tag=method.delivery_tag)


def register_consumer(channel: pika.adapters.blocking_connection.BlockingChannel) -> None:
    channel.basic_qos(prefetch_count=1)
    channel.basic_consume(
        queue="forecast.jobs",
        on_message_callback=handle_forecast_job,
    )
    logger.info("[consumer] Aguardando mensagens em forecast.jobs")
