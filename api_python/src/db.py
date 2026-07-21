import os
import psycopg2
import psycopg2.extras

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://sop:sop@localhost:5432/sop")


def get_connection():
    conn = psycopg2.connect(DATABASE_URL)
    conn.autocommit = False
    return conn


def save_forecast_results(
    job_id: str,
    scenario_id: str,
    run_stats: dict,
    item_stats: list[dict],
) -> None:
    """Persiste resultados em transação única: run_stats + item_stats + status do job + status do cenário + outbox."""
    import uuid

    conn = get_connection()
    try:
        cur = conn.cursor()

        cur.execute(
            """
            UPDATE forecast_jobs
            SET status = 'DONE', finished_at = NOW()
            WHERE id = %s AND status = 'RUNNING'
            """,
            (job_id,),
        )

        cur.execute(
            """
            INSERT INTO forecast_run_stats
              (id, forecast_job_id, scenario_id, total_items, items_ok, items_failed,
               processing_seconds, forecast_length, autots_version, created_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, NOW())
            ON CONFLICT (forecast_job_id) DO UPDATE SET
              total_items = EXCLUDED.total_items,
              items_ok = EXCLUDED.items_ok,
              items_failed = EXCLUDED.items_failed,
              processing_seconds = EXCLUDED.processing_seconds
            """,
            (
                str(uuid.uuid4()),
                job_id,
                scenario_id,
                run_stats["total_items"],
                run_stats["items_ok"],
                run_stats["items_failed"],
                run_stats["processing_seconds"],
                run_stats["forecast_length"],
                run_stats["autots_version"],
            ),
        )

        if item_stats:
            psycopg2.extras.execute_values(
                cur,
                """
                INSERT INTO forecast_item_stats
                  (id, forecast_job_id, scenario_id, item_code, model_used,
                   mape, mae, smape, series_length, had_error, error_message, created_at)
                VALUES %s
                ON CONFLICT (forecast_job_id, item_code) DO NOTHING
                """,
                [
                    (
                        str(uuid.uuid4()),
                        job_id,
                        scenario_id,
                        s["item_code"],
                        s["model_used"],
                        s.get("mape"),
                        s.get("mae"),
                        s.get("smape"),
                        s.get("series_length", 0),
                        s.get("had_error", False),
                        s.get("error_message"),
                        "NOW()",
                    )
                    for s in item_stats
                ],
                template="(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,NOW())",
            )

        cur.execute(
            """
            UPDATE scenarios SET status = 'FORECASTED', updated_at = NOW()
            WHERE id = %s
            """,
            (scenario_id,),
        )

        cur.execute(
            """
            INSERT INTO outbox (id, event_type, payload, status, error_count, created_at)
            VALUES (%s, 'SCENARIO_STATUS_CHANGED', %s, 'PENDING', 0, NOW())
            """,
            (
                str(uuid.uuid4()),
                psycopg2.extras.Json({"scenarioId": scenario_id, "newStatus": "FORECASTED"}),
            ),
        )

        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def save_forecast_error(job_id: str, scenario_id: str, error_message: str) -> None:
    import uuid

    conn = get_connection()
    try:
        cur = conn.cursor()

        cur.execute(
            """
            UPDATE forecast_jobs
            SET status = 'FAILED', error_message = %s, finished_at = NOW()
            WHERE id = %s AND status = 'RUNNING'
            """,
            (error_message[:2000], job_id),
        )

        cur.execute(
            """
            UPDATE scenarios SET status = 'FORECAST_ERROR', updated_at = NOW()
            WHERE id = %s
            """,
            (scenario_id,),
        )

        cur.execute(
            """
            INSERT INTO outbox (id, event_type, payload, status, error_count, created_at)
            VALUES (%s, 'SCENARIO_STATUS_CHANGED', %s, 'PENDING', 0, NOW())
            """,
            (
                str(uuid.uuid4()),
                psycopg2.extras.Json({"scenarioId": scenario_id, "newStatus": "FORECAST_ERROR"}),
            ),
        )

        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def acquire_job_lock(job_id: str) -> str | None:
    """SELECT FOR UPDATE SKIP LOCKED. Retorna status atual ou None se outra instância tiver o lock."""
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT status FROM forecast_jobs WHERE id = %s FOR UPDATE SKIP LOCKED",
            (job_id,),
        )
        row = cur.fetchone()
        if not row:
            conn.rollback()
            conn.close()
            return None

        status = row[0]
        if status in ("RUNNING", "DONE", "FAILED"):
            conn.rollback()
            conn.close()
            return status

        cur.execute(
            "UPDATE forecast_jobs SET status = 'RUNNING', started_at = NOW() WHERE id = %s",
            (job_id,),
        )
        conn.commit()
        conn.close()
        return "PENDING"
    except Exception:
        conn.rollback()
        conn.close()
        raise
