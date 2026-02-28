import json
import os
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

import boto3
from motor.motor_asyncio import AsyncIOMotorClient

AWS_REGION = os.environ.get("AWS_REGION", "ap-south-1")
S3_BUCKET = os.environ.get("S3_BUCKET")
SQS_QUEUE_URL = os.environ.get("SQS_QUEUE_URL")
MONGO_URL = os.environ.get("MONGO_URL")
DB_NAME = os.environ.get("DB_NAME", "printquick")
LIBREOFFICE_BIN = os.environ.get("LIBREOFFICE_BIN", "soffice")

s3 = boto3.client("s3", region_name=AWS_REGION)
sqs = boto3.client("sqs", region_name=AWS_REGION)


def office_to_pdf(input_path: Path, out_dir: Path) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    cmd = [
        LIBREOFFICE_BIN,
        "--headless",
        "--nologo",
        "--nolockcheck",
        "--nodefault",
        "--nofirststartwizard",
        "--convert-to",
        "pdf",
        "--outdir",
        str(out_dir),
        str(input_path),
    ]
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(p.stderr or p.stdout or "LibreOffice conversion failed")

    output_pdf = out_dir / (input_path.stem + ".pdf")
    if not output_pdf.exists():
        raise RuntimeError("Converted PDF not found")
    return output_pdf


async def main():
    if not (S3_BUCKET and SQS_QUEUE_URL and MONGO_URL):
        raise RuntimeError("Missing S3_BUCKET / SQS_QUEUE_URL / MONGO_URL")

    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]

    while True:
        resp = sqs.receive_message(
            QueueUrl=SQS_QUEUE_URL,
            MaxNumberOfMessages=1,
            WaitTimeSeconds=20,
            VisibilityTimeout=300,
        )

        msgs = resp.get("Messages", [])
        if not msgs:
            continue

        msg = msgs[0]
        receipt = msg["ReceiptHandle"]

        try:
            body = json.loads(msg["Body"])
            order_id = body["order_id"]
            operator_id = body["operator_id"]
            file_id = body["file_id"]
            stored_key = body.get("stored_s3_key")
            preview_key = body.get("preview_s3_key") or f"previews/{operator_id}/{order_id}/{file_id}.pdf"

            if not stored_key:
                raise RuntimeError("stored_s3_key missing")

            # Ensure record still expects conversion
            order = await db.orders.find_one(
                {"order_id": order_id, "operator_id": operator_id},
                {"_id": 0},
            )
            if not order:
                sqs.delete_message(QueueUrl=SQS_QUEUE_URL, ReceiptHandle=receipt)
                continue

            f = next((x for x in order.get("files", []) if x.get("file_id") == file_id), None)
            if not f:
                sqs.delete_message(QueueUrl=SQS_QUEUE_URL, ReceiptHandle=receipt)
                continue

            if f.get("preview_status") not in ("converting", "pending"):
                # Already ready/failed, nothing to do
                sqs.delete_message(QueueUrl=SQS_QUEUE_URL, ReceiptHandle=receipt)
                continue

            ext = Path(stored_key).suffix.lower()
            if ext == ".pdf" or ext in (".png", ".jpg", ".jpeg"):
                # No conversion needed
                await db.orders.update_one(
                    {"order_id": order_id, "operator_id": operator_id, "files.file_id": file_id},
                    {
                        "$set": {
                            "files.$.preview_status": "ready",
                            "files.$.preview_error": None,
                            "files.$.preview_s3_key": stored_key,
                        }
                    },
                )
                sqs.delete_message(QueueUrl=SQS_QUEUE_URL, ReceiptHandle=receipt)
                continue

            with tempfile.TemporaryDirectory() as td:
                td = Path(td)
                src_path = td / f"src{ext}"
                out_dir = td / "out"

                s3.download_file(S3_BUCKET, stored_key, str(src_path))

                if ext == ".txt":
                    # Minimal txt->pdf using reportlab already in backend deps; easiest is to call python from repo,
                    # but worker is standalone. We'll convert txt via libreoffice too for simplicity.
                    pdf_path = office_to_pdf(src_path, out_dir)
                else:
                    pdf_path = office_to_pdf(src_path, out_dir)

                s3.upload_file(
                    str(pdf_path),
                    S3_BUCKET,
                    preview_key,
                    ExtraArgs={"ContentType": "application/pdf"},
                )

            await db.orders.update_one(
                {"order_id": order_id, "operator_id": operator_id, "files.file_id": file_id},
                {
                    "$set": {
                        "files.$.preview_status": "ready",
                        "files.$.preview_error": None,
                        "files.$.preview_mime_type": "application/pdf",
                        "files.$.preview_s3_key": preview_key,
                        "files.$.preview_filename": f"{file_id}.pdf",
                    }
                },
            )

            sqs.delete_message(QueueUrl=SQS_QUEUE_URL, ReceiptHandle=receipt)

        except Exception as e:
            # Mark as failed, but keep message consumed to avoid infinite poison loops.
            try:
                # best-effort parse
                body = json.loads(msg.get("Body", "{}"))
                order_id = body.get("order_id")
                operator_id = body.get("operator_id")
                file_id = body.get("file_id")
                if order_id and operator_id and file_id:
                    await db.orders.update_one(
                        {"order_id": order_id, "operator_id": operator_id, "files.file_id": file_id},
                        {"$set": {"files.$.preview_status": "failed", "files.$.preview_error": str(e)[:300]}},
                    )
            except Exception:
                pass

            try:
                sqs.delete_message(QueueUrl=SQS_QUEUE_URL, ReceiptHandle=receipt)
            except Exception:
                pass

            time.sleep(1)


if __name__ == "__main__":
    import asyncio

    asyncio.run(main())
