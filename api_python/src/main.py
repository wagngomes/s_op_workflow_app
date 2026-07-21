import os
import logging
import time
import pika

from .consumer import register_consumer

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("worker_python")

RABBITMQ_URL = os.environ.get("RABBITMQ_URL", "amqp://sop:sop@localhost:5672")


def connect_with_retry(url: str, retries: int = 10, delay: float = 3.0) -> pika.BlockingConnection:
    for attempt in range(1, retries + 1):
        try:
            params = pika.URLParameters(url)
            params.heartbeat = 600          # longo para jobs AutoTS demorados
            params.blocked_connection_timeout = 300
            return pika.BlockingConnection(params)
        except Exception as exc:
            logger.warning("RabbitMQ not ready (attempt %d/%d): %s", attempt, retries, exc)
            if attempt == retries:
                raise
            time.sleep(delay)
    raise RuntimeError("Could not connect to RabbitMQ")


def setup_queues(channel: pika.adapters.blocking_connection.BlockingChannel) -> None:
    channel.exchange_declare(exchange="sop.dlx", exchange_type="direct", durable=True)
    channel.queue_declare(queue="forecast.jobs.dlq", durable=True)
    channel.queue_bind(queue="forecast.jobs.dlq", exchange="sop.dlx", routing_key="forecast.jobs")

    channel.exchange_declare(exchange="sop.direct", exchange_type="direct", durable=True)
    channel.queue_declare(
        queue="forecast.jobs",
        durable=True,
        arguments={
            "x-dead-letter-exchange": "sop.dlx",
            "x-dead-letter-routing-key": "forecast.jobs",
        },
    )
    channel.queue_bind(queue="forecast.jobs", exchange="sop.direct", routing_key="forecast.jobs")
    logger.info("Queues declared.")


def main() -> None:
    logger.info("Starting worker_python (AutoTS forecast consumer)...")
    connection = connect_with_retry(RABBITMQ_URL)
    channel = connection.channel()

    setup_queues(channel)
    register_consumer(channel)

    logger.info("Worker ready. Waiting for messages.")
    try:
        channel.start_consuming()
    except KeyboardInterrupt:
        logger.info("Worker stopped.")
        channel.stop_consuming()
    finally:
        connection.close()


if __name__ == "__main__":
    main()
