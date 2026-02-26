from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Depends, Header
from fastapi.responses import FileResponse, RedirectResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
import qrcode
import boto3
from botocore.exceptions import ClientError
import aiofiles
from apscheduler.schedulers.asyncio import AsyncIOScheduler
import shutil
import subprocess
import random
import string
from pymongo import ReturnDocument
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import letter

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# MongoDB connection
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

# JWT Configuration
JWT_SECRET = os.environ.get("JWT_SECRET", "your-secret-key-change-in-production")
JWT_ALGORITHM = "HS256"
JWT_EXPIRY_HOURS = 24 * 7  # 7 days

# File upload configuration
UPLOAD_DIR = ROOT_DIR / "uploads"
QR_DIR = ROOT_DIR / "qr_codes"
UPLOAD_DIR.mkdir(exist_ok=True)
QR_DIR.mkdir(exist_ok=True)

# ==================== S3 Storage (production) ====================
# In production (ECS/Fargate), local disk is ephemeral. We store uploads, previews and QR codes in S3 and
# return short-lived pre-signed URLs (Option A).
S3_BUCKET = os.environ.get("S3_BUCKET")
S3_PREFIX = os.environ.get("S3_PREFIX", "printquick")
S3_URL_EXPIRES_SECONDS = int(os.environ.get("S3_URL_EXPIRES_SECONDS", "300"))

_s3 = boto3.client("s3") if S3_BUCKET else None


def _s3_key(*parts: str) -> str:
    clean = []
    for p in parts:
        if not p:
            continue
        p = str(p).strip("/")
        p = p.replace("..", "")
        clean.append(p)
    return "/".join([S3_PREFIX.strip("/")] + clean)


def _s3_put_bytes(key: str, data: bytes, content_type: Optional[str] = None) -> None:
    if not _s3:
        raise RuntimeError("S3 is not configured (missing S3_BUCKET)")
    extra = {}
    if content_type:
        extra["ContentType"] = content_type
    _s3.put_object(Bucket=S3_BUCKET, Key=key, Body=data, **extra)


def _s3_upload_file(local_path: Path, key: str, content_type: Optional[str] = None) -> None:
    if not _s3:
        raise RuntimeError("S3 is not configured (missing S3_BUCKET)")
    extra_args = None
    if content_type:
        extra_args = {"ContentType": content_type}
    if extra_args:
        _s3.upload_file(str(local_path), S3_BUCKET, key, ExtraArgs=extra_args)
    else:
        _s3.upload_file(str(local_path), S3_BUCKET, key)


def _s3_presign_get(key: str) -> str:
    if not _s3:
        raise RuntimeError("S3 is not configured (missing S3_BUCKET)")
    return _s3.generate_presigned_url(
        "get_object",
        Params={"Bucket": S3_BUCKET, "Key": key},
        ExpiresIn=S3_URL_EXPIRES_SECONDS,
    )


def _s3_delete_prefix(prefix: str) -> None:
    """Best-effort delete all keys under a prefix."""
    if not _s3:
        return
    paginator = _s3.get_paginator("list_objects_v2")
    for page in paginator.paginate(Bucket=S3_BUCKET, Prefix=prefix):
        contents = page.get("Contents") or []
        if not contents:
            continue
        objs = [{"Key": obj["Key"]} for obj in contents]
        _s3.delete_objects(Bucket=S3_BUCKET, Delete={"Objects": objs})

MAX_FILES_PER_ORDER = 10
MAX_FILE_SIZE = 25 * 1024 * 1024  # 25MB
RETENTION_MINUTES = 15

OPERATOR_CODE_LEN = 4
ORDER_CODE_WIDTH = 4
ORDER_CODE_MAX = 10**ORDER_CODE_WIDTH - 1  # 9999

ALLOWED_EXTS = {".pdf", ".docx", ".pptx", ".xlsx", ".txt", ".png", ".jpg", ".jpeg"}
CONVERT_TO_PDF_EXTS = {".docx", ".pptx", ".xlsx", ".txt"}
IMAGE_EXTS = {".png", ".jpg", ".jpeg"}

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


# ==================== Models ====================
class UserRegister(BaseModel):
    email: EmailStr
    phone: str
    password: str
    operator_name: str
    location: str
    shop_name: Optional[str] = None


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str
    email: str
    phone: str
    shop_name: Optional[str] = None
    operator_name: str
    location: str
    operator_id: str
    qr_code_url: str
    upload_url: str
    subscription_status: Optional[str] = None  # "trial" | "active" | "inactive"
    trial_ends_at: Optional[str] = None
    created_at: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class FileInfo(BaseModel):
    model_config = ConfigDict(extra="ignore")

    file_id: str
    filename: str
    size: int
    mime_type: str
    uploaded_at: str
    preview_filename: str
    preview_mime_type: str


class OrderResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    order_id: str
    operator_id: str
    files: List[FileInfo]
    created_at: str
    expires_at: str


class UploadConfirmation(BaseModel):
    success: bool
    order_id: str
    message: str
    files_count: int
    created_at: str
    expires_at: str


class OperatorInfo(BaseModel):
    operator_id: str
    shop_name: Optional[str] = None


# ==================== Subscription Helpers ====================
def _is_subscription_active(user_doc: Optional[dict]) -> bool:
    if not user_doc:
        return False

    status = user_doc.get("subscription_status")
    if status == "active":
        return True

    # 30-day free trial
    if status == "trial":
        trial_ends_at = user_doc.get("trial_ends_at")
        if not trial_ends_at:
            return False
        try:
            return datetime.fromisoformat(trial_ends_at) > datetime.now(timezone.utc)
        except Exception:
            return False

    # Missing/other values => inactive (paywall)
    return False


async def _require_active_subscription(operator_id: str) -> None:
    operator = await db.users.find_one({"operator_id": operator_id}, {"_id": 0})
    if not operator:
        raise HTTPException(status_code=404, detail="Operator not found")
    if not _is_subscription_active(operator):
        raise HTTPException(status_code=402, detail="Subscription inactive")


# ==================== Auth Helpers ====================
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))


def create_access_token(user_id: str) -> str:
    payload = {
        "user_id": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRY_HOURS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


async def _get_user_from_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("user_id")
        user = await db.users.find_one({"id": user_id}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


async def get_current_user(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")

    token = authorization.split(" ")[1]
    return await _get_user_from_token(token)


async def _generate_unique_operator_code() -> str:
    """Generate a unique 4-char alphanumeric operator code."""
    alphabet = string.ascii_uppercase + string.digits
    for _ in range(200):
        code = "".join(random.choices(alphabet, k=OPERATOR_CODE_LEN))
        existing = await db.users.find_one({"operator_id": code}, {"_id": 0})
        if not existing:
            return code
    raise RuntimeError("Failed to generate unique operator code")


async def _next_order_code(operator_id: str) -> str:
    """Get next ascending 4-digit order code for a given operator."""
    doc = await db.counters.find_one_and_update(
        {"_id": f"order:{operator_id}"},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    seq = int(doc.get("seq", 0))
    if seq > ORDER_CODE_MAX:
        raise HTTPException(status_code=400, detail="Order limit reached for this operator")
    return str(seq).zfill(ORDER_CODE_WIDTH)


def _order_storage_dir(operator_id: str, order_code: str) -> Path:
    # Ensure uniqueness on disk even if order codes are per-operator.
    return UPLOAD_DIR / f"{operator_id}_{order_code}"


def _txt_to_pdf(txt_path: Path, pdf_path: Path) -> None:
    c = canvas.Canvas(str(pdf_path), pagesize=letter)
    width, height = letter
    y = height - 72
    with open(txt_path, "r", encoding="utf-8", errors="ignore") as f:
        for line in f:
            if y < 72:
                c.showPage()
                y = height - 72
            c.drawString(72, y, line.rstrip("\n")[:200])
            y -= 14
    c.save()


def _office_to_pdf(input_path: Path, out_dir: Path) -> Path:
    """Convert Office docs to PDF via LibreOffice (headless).

    Requirements:
      - LibreOffice installed
      - `soffice` available on PATH (or set LIBREOFFICE_BIN)

    Works on Windows and Linux.
    """
    out_dir.mkdir(parents=True, exist_ok=True)

    soffice = os.environ.get("LIBREOFFICE_BIN", "soffice")

    cmd = [
        soffice,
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

    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(f"LibreOffice conversion failed: {result.stderr or result.stdout}")

    output_pdf = out_dir / (input_path.stem + ".pdf")
    if not output_pdf.exists():
        raise RuntimeError("Converted PDF not found")
    return output_pdf


def generate_qr_code(operator_id: str) -> str:
    """Generate QR code for operator and return filename.

    If S3 is configured, store the QR PNG in S3 and return the filename.
    Otherwise, store locally under qr_codes/ (dev mode).
    """
    frontend_url = os.environ.get("FRONTEND_URL", "http://localhost:3000")
    upload_url = f"{frontend_url}/upload/{operator_id}"

    qr = qrcode.QRCode(version=1, box_size=10, border=5)
    qr.add_data(upload_url)
    qr.make(fit=True)

    img = qr.make_image(fill_color="black", back_color="white")

    filename = f"{operator_id}.png"

    if _s3:
        from io import BytesIO

        buf = BytesIO()
        img.save(buf, format="PNG")
        _s3_put_bytes(_s3_key("qr", filename), buf.getvalue(), content_type="image/png")
    else:
        filepath = QR_DIR / filename
        img.save(str(filepath))

    return filename


# ==================== Cleanup Job ====================
async def cleanup_expired_orders():
    # Delete orders and files older than RETENTION_MINUTES.
    try:
        cutoff_time = datetime.now(timezone.utc) - timedelta(minutes=RETENTION_MINUTES)
        cutoff_iso = cutoff_time.isoformat()

        expired_orders = await db.orders.find({"created_at": {"$lt": cutoff_iso}}, {"_id": 0}).to_list(1000)
        for order in expired_orders:
            order_id = order["order_id"]
            operator_id = order.get("operator_id", "UNK")

            if _s3:
                prefix = _s3_key("orders", operator_id, order_id)
                _s3_delete_prefix(prefix)
                logger.info(f"Deleted S3 files for order {order_id}")
            else:
                dir_path = order.get("order_dir")
                order_dir = Path(dir_path) if dir_path else _order_storage_dir(operator_id, order_id)
                if order_dir.exists():
                    shutil.rmtree(order_dir)
                    logger.info(f"Deleted files for order {order_id}")

        result = await db.orders.delete_many({"created_at": {"$lt": cutoff_iso}})
        if result.deleted_count > 0:
            logger.info(f"Cleaned up {result.deleted_count} expired orders")
    except Exception as e:
        logger.error(f"Error in cleanup job: {e}")



scheduler: Optional[AsyncIOScheduler] = None


@app.on_event("startup")
async def startup():
    global scheduler
    scheduler = AsyncIOScheduler()
    scheduler.add_job(cleanup_expired_orders, "interval", minutes=1)
    scheduler.start()


# ==================== Routes ====================
@api_router.get("/")
async def root():
    return {"message": "PrintQuick API"}


@api_router.post("/auth/register", response_model=TokenResponse)
async def register(user_data: UserRegister):
    existing = await db.users.find_one({"email": user_data.email}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    user_id = str(uuid.uuid4())
    operator_id = await _generate_unique_operator_code()
    password_hash = hash_password(user_data.password)

    qr_filename = generate_qr_code(operator_id)

    backend_url = os.environ.get("REACT_APP_BACKEND_URL", "http://localhost:8001")
    frontend_url = os.environ.get("FRONTEND_URL", "http://localhost:3000")

    qr_code_url = f"{backend_url}/api/qr/{qr_filename}"
    upload_url = f"{frontend_url}/upload/{operator_id}"

    now = datetime.now(timezone.utc)
    user_doc = {
        "id": user_id,
        "email": user_data.email,
        "phone": user_data.phone,
        "shop_name": user_data.shop_name,
        "operator_name": user_data.operator_name,
        "location": user_data.location,
        "password_hash": password_hash,
        "operator_id": operator_id,
        "qr_code_url": qr_code_url,
        "upload_url": upload_url,
        "subscription_status": "trial",  # 30-day free trial by default
        "trial_ends_at": (now + timedelta(days=30)).isoformat(),
        "created_at": now.isoformat(),
    }

    await db.users.insert_one(user_doc)

    token = create_access_token(user_id)
    user_doc.pop("password_hash")
    return TokenResponse(access_token=token, user=UserResponse(**user_doc))


@api_router.post("/auth/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user or not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = create_access_token(user["id"])
    user.pop("password_hash")
    return TokenResponse(access_token=token, user=UserResponse(**user))


@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    current_user.pop("password_hash", None)
    return UserResponse(**current_user)


@api_router.get("/qr/{filename}")
async def get_qr_code(filename: str, download: bool = False):
    """Serve operator QR code.

    - default: inline image (for <img> usage)
    - download=true: force download attachment
    """
    # filename is <operator_id>.png
    operator_id = Path(filename).stem
    await _require_active_subscription(operator_id)

    if _s3:
        key = _s3_key("qr", filename)
        try:
            url = _s3_presign_get(key)
        except ClientError:
            raise HTTPException(status_code=404, detail="QR code not found")
        return RedirectResponse(url, status_code=302)

    filepath = QR_DIR / filename
    if not filepath.exists():
        raise HTTPException(status_code=404, detail="QR code not found")

    if download:
        return FileResponse(filepath, media_type="image/png", filename=filename)

    return FileResponse(filepath, media_type="image/png")


@api_router.get("/upload/{operator_id}", response_model=OperatorInfo)
async def get_operator_info(operator_id: str):
    # If subscription inactive, QR/upload should be blocked
    await _require_active_subscription(operator_id)

    operator = await db.users.find_one({"operator_id": operator_id}, {"_id": 0})
    if not operator:
        raise HTTPException(status_code=404, detail="Operator not found")
    return OperatorInfo(operator_id=operator_id, shop_name=operator.get("shop_name"))


@api_router.post("/upload/{operator_id}", response_model=UploadConfirmation)
async def upload_files(operator_id: str, files: List[UploadFile] = File(...)):
    # If subscription inactive, QR/upload should be blocked
    await _require_active_subscription(operator_id)

    operator = await db.users.find_one({"operator_id": operator_id}, {"_id": 0})
    if not operator:
        raise HTTPException(status_code=404, detail="Operator not found")

    if len(files) > MAX_FILES_PER_ORDER:
        raise HTTPException(status_code=400, detail=f"Maximum {MAX_FILES_PER_ORDER} files allowed")
    if len(files) == 0:
        raise HTTPException(status_code=400, detail="No files provided")

    order_id = await _next_order_code(operator_id)
    order_dir = _order_storage_dir(operator_id, order_id)
    order_dir.mkdir(exist_ok=True)

    file_infos = []

    try:
        for file in files:
            content = await file.read()
            if len(content) > MAX_FILE_SIZE:
                raise HTTPException(status_code=400, detail=f"File {file.filename} exceeds 25MB limit")

            file_id = str(uuid.uuid4())
            file_ext = Path(file.filename).suffix.lower()
            if file_ext not in ALLOWED_EXTS:
                raise HTTPException(
                    status_code=400,
                    detail=f"Unsupported file type: {file_ext}. Allowed: {', '.join(sorted(ALLOWED_EXTS))}",
                )

            safe_filename = f"{file_id}{file_ext}"
            filepath = order_dir / safe_filename

            async with aiofiles.open(filepath, "wb") as f:
                await f.write(content)

            # Determine preview artifact
            preview_filename = safe_filename
            preview_mime_type = file.content_type or "application/octet-stream"

            if file_ext in CONVERT_TO_PDF_EXTS:
                try:
                    if file_ext == ".txt":
                        preview_filename = f"{file_id}.pdf"
                        _txt_to_pdf(filepath, order_dir / preview_filename)
                    else:
                        converted_pdf = _office_to_pdf(filepath, order_dir)
                        preview_filename = f"{file_id}.pdf"
                        # LibreOffice outputs <stem>.pdf; rename to stable name
                        if converted_pdf.name != preview_filename:
                            shutil.move(str(converted_pdf), str(order_dir / preview_filename))
                    preview_mime_type = "application/pdf"
                except Exception as e:
                    logger.error(f"Conversion failed for {file.filename}: {e}")
                    # Keep original as preview; frontend will treat as non-previewable
                    preview_filename = safe_filename
                    preview_mime_type = file.content_type or "application/octet-stream"

            elif file_ext in IMAGE_EXTS:
                # images are previewable as-is
                preview_filename = safe_filename
                preview_mime_type = file.content_type or "image/*"

            elif file_ext == ".pdf":
                preview_filename = safe_filename
                preview_mime_type = "application/pdf"

            # Push to S3 (recommended for production/ECS)
            s3_key = None
            preview_s3_key = None
            if _s3:
                s3_key = _s3_key("orders", operator_id, order_id, safe_filename)
                _s3_upload_file(filepath, s3_key, content_type=(file.content_type or "application/octet-stream"))

                prev_path = order_dir / preview_filename
                preview_s3_key = _s3_key("orders", operator_id, order_id, preview_filename)
                _s3_upload_file(prev_path, preview_s3_key, content_type=preview_mime_type)

                # Best-effort delete local copies to keep tasks stateless
                try:
                    if filepath.exists():
                        filepath.unlink()
                except Exception:
                    pass
                try:
                    if prev_path.exists() and prev_path != filepath:
                        prev_path.unlink()
                except Exception:
                    pass

            file_infos.append(
                {
                    "file_id": file_id,
                    "filename": file.filename,
                    "size": len(content),
                    "mime_type": file.content_type or "application/octet-stream",
                    "uploaded_at": datetime.now(timezone.utc).isoformat(),
                    "stored_filename": safe_filename,
                    "preview_filename": preview_filename,
                    "preview_mime_type": preview_mime_type,
                    "s3_key": s3_key,
                    "preview_s3_key": preview_s3_key,
                }
            )

    except HTTPException:
        if order_dir.exists():
            shutil.rmtree(order_dir)
        raise
    except Exception as e:
        if order_dir.exists():
            shutil.rmtree(order_dir)
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")

    now = datetime.now(timezone.utc)
    order_doc = {
        "order_id": order_id,
        "operator_id": operator_id,
        "order_dir": str(order_dir),
        "files": file_infos,
        "created_at": now.isoformat(),
        "expires_at": (now + timedelta(minutes=RETENTION_MINUTES)).isoformat(),
    }
    await db.orders.insert_one(order_doc)

    return UploadConfirmation(
        success=True,
        order_id=order_id,
        message="Files uploaded successfully",
        files_count=len(files),
        created_at=order_doc["created_at"],
        expires_at=order_doc["expires_at"],
    )


@api_router.get("/orders", response_model=List[OrderResponse])
async def get_orders(current_user: dict = Depends(get_current_user)):
    operator_id = current_user["operator_id"]
    cutoff_time = datetime.now(timezone.utc) - timedelta(minutes=RETENTION_MINUTES)

    orders = (
        await db.orders.find(
            {"operator_id": operator_id, "created_at": {"$gte": cutoff_time.isoformat()}},
            {"_id": 0},
        )
        .sort("created_at", -1)
        .to_list(1000)
    )

    return [OrderResponse(**order) for order in orders]


@api_router.get("/orders/{order_id}", response_model=OrderResponse)
async def get_order(order_id: str, current_user: dict = Depends(get_current_user)):
    order = await db.orders.find_one(
        {"order_id": order_id, "operator_id": current_user["operator_id"]},
        {"_id": 0},
    )
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    # Allow viewing even if subscription inactive, but only while order is still within retention.
    try:
        expires_at = datetime.fromisoformat(order["expires_at"])
    except Exception:
        expires_at = None
    if expires_at and expires_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=410, detail="Order expired")

    return OrderResponse(**order)


@api_router.get("/orders/{order_id}/files/{file_id}")
async def get_file(
    order_id: str,
    file_id: str,
    preview: bool = True,
    token: Optional[str] = None,
    authorization: Optional[str] = Header(None),
):
    # Allow token via query string for <img>/<iframe> previews
    if authorization and authorization.startswith("Bearer "):
        current_user = await _get_user_from_token(authorization.split(" ")[1])
    elif token:
        current_user = await _get_user_from_token(token)
    else:
        raise HTTPException(status_code=401, detail="Not authenticated")
    order = await db.orders.find_one(
        {"order_id": order_id, "operator_id": current_user["operator_id"]},
        {"_id": 0},
    )
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    # Allow preview/download/print even if subscription inactive, but only while order is still within retention.
    try:
        expires_at = datetime.fromisoformat(order["expires_at"])
    except Exception:
        expires_at = None
    if expires_at and expires_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=410, detail="Order expired")

    file_info = next((f for f in order["files"] if f["file_id"] == file_id), None)
    if not file_info:
        raise HTTPException(status_code=404, detail="File not found")

    filename_key = "preview_filename" if preview else "stored_filename"
    mime_key = "preview_mime_type" if preview else "mime_type"

    dir_path = order.get("order_dir")
    order_dir = Path(dir_path) if dir_path else _order_storage_dir(order.get("operator_id", "UNK"), order_id)

    media_type = file_info.get(mime_key, file_info["mime_type"])

    # If using S3 storage, redirect to a short-lived signed URL
    if _s3 and (file_info.get("preview_s3_key") or file_info.get("s3_key")):
        key = file_info.get("preview_s3_key") if preview else file_info.get("s3_key")
        if not key:
            key = file_info.get("s3_key")
        if not key:
            raise HTTPException(status_code=404, detail="File not found")
        return RedirectResponse(_s3_presign_get(key), status_code=302)

    filepath = order_dir / file_info.get(filename_key, file_info["stored_filename"])
    if not filepath.exists():
        raise HTTPException(status_code=404, detail="File not found on disk")

    media_type = file_info.get(mime_key, file_info["mime_type"])

    # For in-browser preview we must avoid forcing download.
    # Passing filename triggers Content-Disposition: attachment in many browsers.
    if preview:
        return FileResponse(filepath, media_type=media_type, headers={"Content-Disposition": "inline"})

    return FileResponse(
        filepath,
        media_type=media_type,
        filename=file_info["filename"],
    )


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown():
    client.close()
    if scheduler:
        scheduler.shutdown()
