import os
import logging
import time
import pika

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("worker_python")

RABBITMQ_URL = os.environ.get("RABBITMQ_URL", "amqp://sop:sop@localhost:5672")

# Filas que serão consumidas (definidas nas próximas etapas)
QUEUES = [
    "forecast.jobs",
]


def connect_with_retry(url: str, retries: int = 10, delay: float = 3.0) -> pika.BlockingConnection:
    for attempt in range(1, retries + 1):
        try:
            params = pika.URLParameters(url)
            params.heartbeat = 60
            params.blocked_connection_timeout = 300
            return pika.BlockingConnection(params)
        except Exception as exc:
            logger.warning("RabbitMQ not ready (attempt %d/%d): %s", attempt, retries, exc)
            if attempt == retries:
                raise
            time.sleep(delay)


def setup_queues(channel: pika.adapters.blocking_connection.BlockingChannel) -> None:
    for queue in QUEUES:
        channel.queue_declare(
            queue=queue,
            durable=True,
            arguments={
                "x-dead-letter-exchange": f"{queue}.dlx",
            },
        )
    logger.info("Queues declared: %s", QUEUES)


def main() -> None:
    logger.info("Starting worker_python...")
    connection = connect_with_retry(RABBITMQ_URL)
    channel = connection.channel()
    channel.basic_qos(prefetch_count=1)
    setup_queues(channel)
    logger.info("Worker ready. Waiting for messages.")

    # Consumers são registrados nas próximas etapas
    try:
        channel.start_consuming()
    except KeyboardInterrupt:
        logger.info("Worker stopped.")
        channel.stop_consuming()
    finally:
        connection.close()


if __name__ == "__main__":
    main()
