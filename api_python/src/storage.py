import os
import io
import boto3
from botocore.config import Config

S3_ENDPOINT = os.environ.get("S3_ENDPOINT", "http://localhost:9000")
S3_ACCESS_KEY = os.environ.get("S3_ACCESS_KEY", "minioadmin")
S3_SECRET_KEY = os.environ.get("S3_SECRET_KEY", "minioadmin")
BUCKET = os.environ.get("S3_BUCKET", "sop-files")


def get_s3_client():
    return boto3.client(
        "s3",
        endpoint_url=S3_ENDPOINT,
        aws_access_key_id=S3_ACCESS_KEY,
        aws_secret_access_key=S3_SECRET_KEY,
        config=Config(signature_version="s3v4"),
        region_name="us-east-1",
    )


def download_csv(file_key: str) -> io.BytesIO:
    s3 = get_s3_client()
    response = s3.get_object(Bucket=BUCKET, Key=file_key)
    return io.BytesIO(response["Body"].read())


def upload_parquet(file_key: str, buf: io.BytesIO) -> None:
    s3 = get_s3_client()
    buf.seek(0)
    s3.put_object(Bucket=BUCKET, Key=file_key, Body=buf.getvalue(), ContentType="application/octet-stream")
