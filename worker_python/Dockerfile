FROM python:3.12-slim

WORKDIR /app

# Dependências do sistema para psycopg2 e compilação
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Dependências Python
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Código fonte
COPY src/ ./src/

RUN addgroup --system --gid 1001 worker && adduser --system --uid 1001 --ingroup worker worker
USER worker

CMD ["python", "src/main.py"]
