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
import aiofiles
from apscheduler.schedulers.asyncio import AsyncIOScheduler
import shutil
import subprocess
import random
import string
import asyncio
from pymongo import ReturnDocument
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import letter

# Email & SMS imports
import httpx
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import aiosmtplib
import boto3
import json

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
UPLOAD_DIR = ROOT_DIR / "uploads"  # legacy local storage (kept for dev, not used in S3 mode)
QR_DIR = ROOT_DIR / "qr_codes"
UPLOAD_DIR.mkdir(exist_ok=True)
QR_DIR.mkdir(exist_ok=True)

AWS_REGION = os.environ.get("AWS_REGION", "ap-south-1")
S3_BUCKET = os.environ.get("S3_BUCKET")
SQS_QUEUE_URL = os.environ.get("SQS_QUEUE_URL")

_s3 = boto3.client("s3", region_name=AWS_REGION)
_sqs = boto3.client("sqs", region_name=AWS_REGION)


MAX_FILES_PER_ORDER = 10
MAX_FILE_SIZE = 25 * 1024 * 1024  # 25MB
RETENTION_MINUTES = 15

# Preview conversion settings
# NOTE: LibreOffice can be unstable with high parallelism on Windows.
MAX_CONCURRENT_CONVERSIONS = int(os.environ.get("MAX_CONCURRENT_CONVERSIONS", "1"))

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

    @staticmethod
    def _validate_password(pw: str) -> None:
        if pw is None:
            raise ValueError("Password is required")
        if len(pw) < 8 or len(pw) > 16:
            raise ValueError("Password must be 8-16 characters long")
        if not any(ch.isdigit() for ch in pw):
            raise ValueError("Password must contain at least one number")
        specials = set("!@#$%^&*()-_=+[]{};:'\",.<>/?\\|`~")
        if not any(ch in specials for ch in pw):
            raise ValueError("Password must contain at least one special character")

    # pydantic v2 hook
    def model_post_init(self, __context):
        self._validate_password(self.password)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str
    email: str
    email_verified: Optional[bool] = None
    email_verified_at: Optional[str] = None
    phone: str
    phone_verified: Optional[bool] = None
    phone_verified_at: Optional[str] = None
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

    # S3 keys
    stored_s3_key: Optional[str] = None
    preview_s3_key: Optional[str] = None

    # For backward compatibility with older UI code
    preview_filename: str
    preview_mime_type: str

    preview_status: Optional[str] = None  # pending|converting|ready|failed
    preview_error: Optional[str] = None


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
# ==================== OTP (MSG91) Helpers ====================
MSG91_AUTHKEY = os.environ.get("MSG91_AUTHKEY")
MSG91_TEMPLATE_ID = os.environ.get("MSG91_TEMPLATE_ID")
MSG91_OTP_SENDER = os.environ.get("MSG91_OTP_SENDER")  # optional depending on route
DEFAULT_COUNTRY_CODE = os.environ.get("DEFAULT_COUNTRY_CODE", "91")
MSG91_BASE_URL = os.environ.get("MSG91_BASE_URL", "https://control.msg91.com")
OTP_EXPIRY_MINUTES = int(os.environ.get("OTP_EXPIRY_MINUTES", "10"))

# ==================== Email Verification Helpers ====================
EMAIL_VERIFY_EXPIRY_HOURS = int(os.environ.get("EMAIL_VERIFY_EXPIRY_HOURS", "24"))


def _create_email_verify_token(user_id: str, email: str) -> str:
    payload = {
        "purpose": "email_verify",
        "user_id": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(hours=EMAIL_VERIFY_EXPIRY_HOURS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


async def _send_email_verification(email: str, verify_url: str) -> None:
    host = os.environ.get("SMTP_HOST")
    port = int(os.environ.get("SMTP_PORT", "587"))
    user = os.environ.get("SMTP_USER")
    password = os.environ.get("SMTP_PASS")
    from_addr = os.environ.get("SMTP_FROM") or user

    if not (host and user and password and from_addr):
        # Email is optional; fail loudly so you notice in dev
        raise HTTPException(status_code=500, detail="SMTP not configured")

    subject = "Verify your PrintQuick email"
    html = f"""
    <p>Welcome to PrintQuick.</p>
    <p>Please verify your email by clicking the link below:</p>
    <p><a href=\"{verify_url}\">Verify Email</a></p>
    <p>This link expires in {EMAIL_VERIFY_EXPIRY_HOURS} hours.</p>
    """

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = from_addr
    msg["To"] = email
    msg.attach(MIMEText(html, "html"))

    await aiosmtplib.send(
        msg,
        hostname=host,
        port=port,
        start_tls=True,
        username=user,
        password=password,
    )


def _normalize_phone(raw: str) -> str:
    """Return digits-only phone in MSG91 format: countrycode+number.

    If user enters a 10-digit number, we prefix DEFAULT_COUNTRY_CODE.
    """
    digits = "".join(ch for ch in (raw or "") if ch.isdigit())
    if len(digits) == 10:
        digits = f"{DEFAULT_COUNTRY_CODE}{digits}"
    return digits


async def _msg91_send_otp(phone_digits: str) -> None:
    if not MSG91_AUTHKEY or not MSG91_TEMPLATE_ID:
        raise HTTPException(status_code=500, detail="MSG91 not configured")

    url = f"{MSG91_BASE_URL}/api/v5/otp"
    params = {
        "authkey": MSG91_AUTHKEY,
        "template_id": MSG91_TEMPLATE_ID,
        "mobile": phone_digits,
        "otp_expiry": str(OTP_EXPIRY_MINUTES),
    }
    if MSG91_OTP_SENDER:
        params["sender"] = MSG91_OTP_SENDER

    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.get(url, params=params)

    if r.status_code >= 400:
        raise HTTPException(status_code=502, detail="Failed to send OTP")


async def _msg91_verify_otp(phone_digits: str, otp: str) -> None:
    if not MSG91_AUTHKEY:
        raise HTTPException(status_code=500, detail="MSG91 not configured")

    url = f"{MSG91_BASE_URL}/api/v5/otp/verify"
    params = {"authkey": MSG91_AUTHKEY, "mobile": phone_digits, "otp": otp}

    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.get(url, params=params)

    if r.status_code >= 400:
        raise HTTPException(status_code=401, detail="Invalid OTP")

    try:
        data = r.json()
    except Exception:
        data = None

    if isinstance(data, dict) and str(data.get("type", "")).lower() == "error":
        raise HTTPException(status_code=401, detail=data.get("message") or "Invalid OTP")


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


# Global semaphore to avoid spawning many LibreOffice conversions in parallel
_CONVERT_SEM = asyncio.Semaphore(MAX_CONCURRENT_CONVERSIONS)


def _require_s3_configured() -> None:
    if not S3_BUCKET:
        raise HTTPException(status_code=500, detail="S3_BUCKET not configured")


def _require_sqs_configured() -> None:
    if not SQS_QUEUE_URL:
        raise HTTPException(status_code=500, detail="SQS_QUEUE_URL not configured")


def _s3_key_upload(operator_id: str, order_id: str, file_id: str, ext: str) -> str:
    ext = ext if ext.startswith(".") else f".{ext}"
    return f"uploads/{operator_id}/{order_id}/{file_id}{ext}"


def _s3_key_preview(operator_id: str, order_id: str, file_id: str) -> str:
    return f"previews/{operator_id}/{order_id}/{file_id}.pdf"


def generate_qr_code(operator_id: str) -> str:
    """Generate high-contrast QR code optimized for instant scanning and auto-redirect.
    
    Changes made:
    1. ERROR_CORRECT_H (30% redundancy) - Scans even if QR is damaged/dirty
    2. box_size=12 - Larger dots = easier scanning from distance
    3. '1' bit mode - Pure black/white (no grayscale), maximum contrast
    4. Full URL scheme check - Ensures phone recognizes as clickable link
    """
    frontend_url = os.environ.get("FRONTEND_URL", "http://localhost:3000")
    upload_url = f"{frontend_url}/upload/{operator_id}"
    
    # Ensure URL has scheme so phones recognize it as a web link for auto-redirect
    if not upload_url.startswith(("http://", "https://")):
        upload_url = f"https://{upload_url}"
    
    # ERROR_CORRECT_H: Highest error correction (30% redundancy)
    # Allows QR to scan even if partially obscured/damaged
    qr = qrcode.QRCode(
        version=None,  # Auto-fit to content
        error_correction=qrcode.constants.ERROR_CORRECT_H,
        box_size=12,   # Larger pixels for better distance scanning
        border=4,      # Standard quiet zone around QR
    )
    qr.add_data(upload_url)
    qr.make(fit=True)
    
    # Generate image with explicit colors
    img = qr.make_image(fill_color="black", back_color="white")
    
    # Convert to 1-bit (pure black/white) - removes grayscale anti-aliasing
    # Ensures maximum contrast even after printing on low-quality printers
    img = img.convert('1')
    
    filename = f"{operator_id}.png"
    filepath = QR_DIR / filename
    img.save(str(filepath))
    return filename


# ==================== Cleanup Job ====================
async def cleanup_expired_orders():
    """Delete expired order objects from S3, but keep DB records."""
    try:
        cutoff_time = datetime.now(timezone.utc) - timedelta(minutes=RETENTION_MINUTES)
        cutoff_iso = cutoff_time.isoformat()

        expired_orders = await db.orders.find({"created_at": {"$lt": cutoff_iso}}, {"_id": 0}).to_list(1000)
        cleaned = 0

        for order in expired_orders:
            if order.get("files_deleted") is True:
                continue

            order_id = order["order_id"]
            operator_id = order.get("operator_id", "UNK")

            if S3_BUCKET:
                # Delete stored + preview objects (best-effort)
                for f in order.get("files", []):
                    for key in (f.get("stored_s3_key"), f.get("preview_s3_key")):
                        if key:
                            try:
                                _s3.delete_object(Bucket=S3_BUCKET, Key=key)
                            except Exception:
                                pass

            cleaned += 1
            logger.info(f"Deleted S3 objects for order {order_id}")

            await db.orders.update_one(
                {"order_id": order_id, "operator_id": operator_id},
                {"$set": {"files_deleted": True, "files_deleted_at": datetime.now(timezone.utc).isoformat()}},
            )

        if cleaned > 0:
            logger.info(f"Cleaned up S3 objects for {cleaned} expired orders (DB entries retained)")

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


@api_router.post("/auth/register")
async def register(user_data: UserRegister):
    """Register operator and send verification email.

    Account is created in DB, but user cannot login until email is verified.
    """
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
    phone_digits = _normalize_phone(user_data.phone)

    user_doc = {
        "id": user_id,
        "email": user_data.email,
        "email_verified": False,
        "email_verified_at": None,
        "phone": phone_digits,
        "phone_verified": False,
        "phone_verified_at": None,
        "shop_name": user_data.shop_name,
        "operator_name": user_data.operator_name,
        "location": user_data.location,
        "password_hash": password_hash,
        "operator_id": operator_id,
        "qr_code_url": qr_code_url,
        "upload_url": upload_url,
        "subscription_status": "trial",
        "trial_ends_at": (now + timedelta(days=30)).isoformat(),
        "created_at": now.isoformat(),
    }

    await db.users.insert_one(user_doc)

    # Send email verification link (best-effort)
    token = _create_email_verify_token(user_id, user_data.email)
    verify_url = f"{frontend_url}/verify-email?token={token}"
    await _send_email_verification(user_data.email, verify_url)

    # IMPORTANT: do NOT issue access token until email is verified
    return {"success": True, "message": "Registration received. Please verify your email to login."}


@api_router.post("/auth/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user or not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if user.get("email_verified") is not True:
        raise HTTPException(status_code=403, detail="Email not verified")

    token = create_access_token(user["id"])
    user.pop("password_hash")
    return TokenResponse(access_token=token, user=UserResponse(**user))


@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    current_user.pop("password_hash", None)
    return UserResponse(**current_user)


@api_router.get("/auth/email/verify")
async def verify_email(token: str):
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=400, detail="Verification link expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=400, detail="Invalid verification link")

    if payload.get("purpose") != "email_verify":
        raise HTTPException(status_code=400, detail="Invalid verification token")

    user_id = payload.get("user_id")
    email = payload.get("email")
    if not user_id or not email:
        raise HTTPException(status_code=400, detail="Invalid verification token")

    now = datetime.now(timezone.utc)
    user = await db.users.find_one_and_update(
        {"id": user_id, "email": email},
        {"$set": {"email_verified": True, "email_verified_at": now.isoformat()}},
        return_document=ReturnDocument.AFTER,
        projection={"_id": 0},
    )
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    return {"success": True, "message": "Email verified"}


@api_router.post("/auth/email/resend")
async def resend_email_verification(current_user: dict = Depends(get_current_user)):
    if current_user.get("email_verified") is True:
        return {"success": True, "message": "Email already verified"}

    frontend_url = os.environ.get("FRONTEND_URL", "http://localhost:3000")
    token = _create_email_verify_token(current_user["id"], current_user["email"])
    verify_url = f"{frontend_url}/verify-email?token={token}"
    await _send_email_verification(current_user["email"], verify_url)
    return {"success": True, "message": "Verification email sent"}


@api_router.post("/auth/email/resend-public")
async def resend_email_verification_public(payload: dict):
    """Resend verification email without requiring login (since login is blocked until verified)."""
    email = (payload.get("email") or "").strip().lower()
    if not email:
        raise HTTPException(status_code=400, detail="Email is required")

    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user:
        # Don't leak which emails exist
        return {"success": True, "message": "If the email exists, a verification link has been sent"}

    if user.get("email_verified") is True:
        return {"success": True, "message": "Email already verified"}

    frontend_url = os.environ.get("FRONTEND_URL", "http://localhost:3000")
    token = _create_email_verify_token(user["id"], user["email"])
    verify_url = f"{frontend_url}/verify-email?token={token}"
    await _send_email_verification(user["email"], verify_url)
    return {"success": True, "message": "Verification email sent"}


@api_router.get("/qr/{filename}")
async def get_qr_code(filename: str, download: bool = False):
    """Serve operator QR code.

    - default: inline image (for <img> usage)
    - download=true: force download attachment
    """
    # filename is <operator_id>.png
    operator_id = Path(filename).stem
    await _require_active_subscription(operator_id)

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
    _require_s3_configured()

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

            stored_s3_key = _s3_key_upload(operator_id, order_id, file_id, file_ext)
            _s3.put_object(Bucket=S3_BUCKET, Key=stored_s3_key, Body=content)

            # Preview fields
            preview_status = "ready"
            preview_error = None
            preview_s3_key = None

            preview_filename = f"{file_id}{file_ext}"
            preview_mime_type = file.content_type or "application/octet-stream"

            if file_ext in CONVERT_TO_PDF_EXTS:
                preview_status = "pending"
                preview_filename = f"{file_id}.pdf"
                preview_mime_type = "application/pdf"
                preview_s3_key = _s3_key_preview(operator_id, order_id, file_id)

            elif file_ext in IMAGE_EXTS:
                preview_filename = f"{file_id}{file_ext}"
                preview_mime_type = file.content_type or "image/*"
                preview_s3_key = stored_s3_key

            elif file_ext == ".pdf":
                preview_filename = f"{file_id}{file_ext}"
                preview_mime_type = "application/pdf"
                preview_s3_key = stored_s3_key

            file_infos.append(
                {
                    "file_id": file_id,
                    "filename": file.filename,
                    "size": len(content),
                    "mime_type": file.content_type or "application/octet-stream",
                    "uploaded_at": datetime.now(timezone.utc).isoformat(),
                    "stored_s3_key": stored_s3_key,
                    "preview_s3_key": preview_s3_key,
                    "preview_filename": preview_filename,
                    "preview_mime_type": preview_mime_type,
                    "preview_status": preview_status,
                    "preview_error": preview_error,
                }
            )

    except HTTPException:
        # best-effort: delete uploaded S3 keys for this order
        for fi in file_infos:
            key = fi.get("stored_s3_key")
            if key:
                try:
                    _s3.delete_object(Bucket=S3_BUCKET, Key=key)
                except Exception:
                    pass
        raise
    except Exception as e:
        for fi in file_infos:
            key = fi.get("stored_s3_key")
            if key:
                try:
                    _s3.delete_object(Bucket=S3_BUCKET, Key=key)
                except Exception:
                    pass
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")

    now = datetime.now(timezone.utc)
    order_doc = {
        "order_id": order_id,
        "operator_id": operator_id,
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


@api_router.post("/orders/{order_id}/files/{file_id}/prepare-preview")
async def prepare_preview(order_id: str, file_id: str, current_user: dict = Depends(get_current_user)):
    """Enqueue preview conversion job to SQS (no conversion in API)."""
    _require_s3_configured()
    _require_sqs_configured()

    operator_id = current_user["operator_id"]

    # Atomically move from pending -> converting to avoid double-enqueue
    res = await db.orders.update_one(
        {
            "order_id": order_id,
            "operator_id": operator_id,
            "files": {"$elemMatch": {"file_id": file_id, "preview_status": "pending"}},
        },
        {"$set": {"files.$.preview_status": "converting", "files.$.preview_error": None}},
    )

    if res.modified_count == 0:
        # Either already converting/ready/failed, or not found
        order = await db.orders.find_one({"order_id": order_id, "operator_id": operator_id}, {"_id": 0})
        if not order:
            raise HTTPException(status_code=404, detail="Order not found")
        f = next((x for x in order.get("files", []) if x.get("file_id") == file_id), None)
        if not f:
            raise HTTPException(status_code=404, detail="File not found")
        return {"success": True, "status": f.get("preview_status")}

    order = await db.orders.find_one({"order_id": order_id, "operator_id": operator_id}, {"_id": 0})
    f = next((x for x in order.get("files", []) if x.get("file_id") == file_id), None) if order else None
    if not f:
        raise HTTPException(status_code=404, detail="File not found")

    body = {
        "order_id": order_id,
        "operator_id": operator_id,
        "file_id": file_id,
        "stored_s3_key": f.get("stored_s3_key"),
        "preview_s3_key": f.get("preview_s3_key"),
        "mime_type": f.get("mime_type"),
        "filename": f.get("filename"),
    }

    _sqs.send_message(QueueUrl=SQS_QUEUE_URL, MessageBody=json.dumps(body))

    return {"success": True, "status": "converting"}


@api_router.get("/orders/{order_id}/files/{file_id}")
async def get_file(
    order_id: str,
    file_id: str,
    preview: bool = True,
    token: Optional[str] = None,
    authorization: Optional[str] = Header(None),
):
    _require_s3_configured()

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

    if order.get("files_deleted") is True:
        raise HTTPException(status_code=410, detail="Files deleted")

    # Allow preview/download/print even if subscription inactive, but only while order is still within retention.
    try:
        expires_at = datetime.fromisoformat(order["expires_at"])
    except Exception:
        expires_at = None
    if expires_at and expires_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=410, detail="Order expired")

    file_info = next((f for f in order.get("files", []) if f.get("file_id") == file_id), None)
    if not file_info:
        raise HTTPException(status_code=404, detail="File not found")

    if preview:
        status = file_info.get("preview_status")
        if status in ("pending", "converting"):
            raise HTTPException(status_code=409, detail="Preview not ready")
        if status == "failed":
            raise HTTPException(status_code=422, detail="Preview generation failed")

        key = file_info.get("preview_s3_key") or file_info.get("stored_s3_key")
        media_type = file_info.get("preview_mime_type") or file_info.get("mime_type")
    else:
        key = file_info.get("stored_s3_key")
        media_type = file_info.get("mime_type")

    if not key:
        raise HTTPException(status_code=404, detail="File key not found")

    url = _s3.generate_presigned_url(
        ClientMethod="get_object",
        Params={"Bucket": S3_BUCKET, "Key": key},
        ExpiresIn=300,
    )

    # Let browser fetch directly from S3
    return RedirectResponse(url=url, status_code=302)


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
