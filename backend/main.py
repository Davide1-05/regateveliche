import os
import shutil
import uuid
import datetime
import traceback
from typing import List, Optional, Dict, Any

from fastapi import FastAPI, Depends, HTTPException, status, UploadFile, File, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlmodel import Session, select, SQLModel, Field as SQLField

from backend.database import get_db, init_db
from backend.config import get_settings
from backend.auth import (
    create_access_token,
    create_refresh_token,
    get_current_user,
    decode_access_token,
    hash_password,
    verify_password,
    create_password_reset_token,
    verify_password_reset_token,
    require_role,
    require_admin
)
from backend.models import (
    User,
    Registration,
    CrewMember,
    Regatta,
    Race,
    TelemetryPoint,
    OCSViolation,
    StartLine,
    Mark,
    NoticeBoardNotice,
    Notification,
    UserNotificationPreference,
    PaymentTransaction,
    RegattaStandings,
    Club,
    ClubMembership,
    FeatureFlag,
    Protest
)
from backend.algorithms.tactical_timing import TacticalTimingEngine, StartLine as TimingStartLine, RaceTiming
from backend.algorithms.ocs_detection import check_ocs_violation
from backend.services.scoring_service import ScoringService, calculate_official_leaderboard

app = FastAPI(
    title="Regatta Management Platform API",
    description="Piattaforma completa per la gestione di regate veliche, inclusa registrazione barche, cronometraggio gare, classifiche, gestione proteste e funzionalità del pannello tattico.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# Inizializzazione tabelle database all'avvio
@app.on_event("startup")
def on_startup():
    init_db()

_settings = get_settings()

# Origini consentite con supporto esteso per Traefik, localhost e IP di rete locale
cors_origins = [
    "http://sail.local",
    "https://sail.local",
    "http://api.sail.local",
    "https://api.sail.local",
    "http://localhost",
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:3000",
]

if hasattr(_settings, "ALLOWED_ORIGINS"):
    if isinstance(_settings.ALLOWED_ORIGINS, list):
        cors_origins.extend(_settings.ALLOWED_ORIGINS)
    elif isinstance(_settings.ALLOWED_ORIGINS, str):
        cors_origins.extend([o.strip() for o in _settings.ALLOWED_ORIGINS.split(",") if o.strip()])

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(set(cors_origins)),
    allow_origin_regex=r"^https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = "uploads"
os.makedirs("uploads/avatars", exist_ok=True)
os.makedirs("uploads/finish_photos", exist_ok=True)

# Monta l'intera cartella uploads (gestisce sia gli avatar che le foto di arrivo)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")
# Mantiene la compatibilità anche se la rotta viene cercata su /static/avatars
app.mount("/static/avatars", StaticFiles(directory="uploads/avatars"), name="avatars")

DEFAULT_FEATURE_FLAGS: Dict[str, bool] = {
    "tactical_dashboard": False,
}

class FeatureFlagUpdate(BaseModel):
    enabled: bool

@app.get(
    "/api/feature-flags",
    summary="Recupera Flag Funzionalità",
    description="Restituisce lo stato globale di tutti i flag funzionalità configurati.",
    tags=["Flag Funzionalità"]
)
def get_feature_flags(db: Session = Depends(get_db)):
    flags = dict(DEFAULT_FEATURE_FLAGS)
    rows = db.exec(select(FeatureFlag)).all()
    for row in rows:
        flags[row.key] = row.enabled
    return flags

@app.put(
    "/api/feature-flags/{key}",
    summary="Aggiorna Flag Funzionalità",
    description="Aggiorna lo stato globale di un plugin (solo amministratori).",
    tags=["Flag Funzionalità"]
)
def set_feature_flag(
    key: str,
    payload: FeatureFlagUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    flag = db.get(FeatureFlag, key)
    if flag:
        flag.enabled = payload.enabled
        flag.updated_by = current_user.id
        flag.updated_at = datetime.datetime.utcnow()
    else:
        flag = FeatureFlag(
            key=key,
            enabled=payload.enabled,
            updated_by=current_user.id,
        )
        db.add(flag)
    db.commit()
    db.refresh(flag)
    return {"key": flag.key, "enabled": flag.enabled}

# ============================================================================
# SCHEMAS
# ============================================================================

class UserCreate(BaseModel):
    email: str
    password: str
    full_name: Optional[str] = None
    class Config:
        extra = "allow"

class ForgotPasswordRequest(BaseModel):
    email: str
    class Config:
        extra = "allow"

class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str
    class Config:
        extra = "allow"

class RefreshTokenRequest(BaseModel):
    refresh_token: str
    class Config:
        extra = "allow"

class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    fiv_number: Optional[str] = None
    operational_status: Optional[str] = None
    class Config:
        extra = "allow"

class CrewMemberItem(BaseModel):
    name: str
    email: str
    phone: Optional[str] = None
    role: str = "crew"
    class Config:
        extra = "allow"

class RegistrationCreate(BaseModel):
    regatta_id: uuid.UUID
    boat_class: str
    hull_number: Optional[str] = None
    sail_number: str
    skipper_name: str
    crew_names: Optional[str] = None
    crew_members: Optional[List[CrewMemberItem]] = []
    signature_hash: str
    class Config:
        extra = "allow"

class RegattaCreateSchema(BaseModel):
    name: str
    code: Optional[str] = "REG"
    organizer_id: str
    start_date: Optional[Any] = None
    end_date: Optional[Any] = None
    scoring_class: Optional[str] = "ORC"
    description: Optional[str] = None
    location: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    entry_fee: Optional[float] = 0.0
    max_boats: Optional[int] = None
    status: Optional[str] = "planning"
    class Config:
        extra = "allow"

class RegattaUpdateSchema(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    organizer_id: Optional[str] = None
    description: Optional[str] = None
    location: Optional[str] = None
    start_date: Optional[Any] = None
    end_date: Optional[Any] = None
    scoring_class: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    entry_fee: Optional[float] = None
    max_boats: Optional[int] = None
    status: Optional[str] = None
    class Config:
        extra = "allow"

class ClubCreateSchema(BaseModel):
    name: str
    federation_code: Optional[str] = None
    email: str
    phone: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    postal_code: Optional[str] = None
    country: Optional[str] = None
    certification_level: str = "bronze"
    class Config:
        extra = "allow"

class ClubUpdateSchema(BaseModel):
    name: Optional[str] = None
    federation_code: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    postal_code: Optional[str] = None
    country: Optional[str] = None
    certification_level: Optional[str] = None
    class Config:
        extra = "allow"

class NoticeCreateSchema(BaseModel):
    regatta_id: Optional[uuid.UUID] = None
    title: str
    content: str
    notice_type: str = "general"
    priority: str = "normal"
    valid_from: Optional[datetime.datetime] = None
    valid_until: Optional[datetime.datetime] = None
    attachment_url: Optional[str] = None
    class Config:
        extra = "allow"

class ProtestCreate(BaseModel):
    protested_boat_name: Optional[str] = None
    protested_boat_id: Optional[str] = None
    rule_infringed: Optional[str] = None
    rule_broken: Optional[str] = None
    incident_description: Optional[str] = None
    description: Optional[str] = None
    incident_time: Optional[str] = None

class ProtestUpdateSchema(BaseModel):
    status: str = "pending"
    decision: Optional[str] = None
    jury_decision: Optional[str] = None
    class Config:
        extra = "allow"

class PaymentRequest(BaseModel):
    payment_method: str
    amount: float
    client_secret: str
    registration_data: Optional[Dict[str, Any]] = None
    class Config:
        extra = "allow"

class NotificationPreferenceUpdate(BaseModel):
    app_notifications_enabled: bool = True
    whatsapp_enabled: bool = False
    sms_enabled: bool = False
    notification_phone: Optional[str] = None
    quiet_hours_start: Optional[int] = 22
    class Config:
        extra = "allow"

class ScoringRequest(BaseModel):
    regatta_id: uuid.UUID
    boat_times: Dict[str, float]
    start_time: Optional[datetime.datetime] = None
    class Config:
        extra = "allow"

class BoatFinishInput(BaseModel):
    boat_id: Optional[str] = None
    sail_number: str
    boat_name: Optional[str] = None
    skipper_name: Optional[str] = None
    club_name: Optional[str] = None
    elapsed_seconds: float
    class Config:
        extra = "allow"

class CalculateWRSRequest(BaseModel):
    regatta_id: uuid.UUID
    start_time: Optional[datetime.datetime] = None
    marks: Optional[List[dict]] = None
    finished_boats: List[BoatFinishInput]
    class Config:
        extra = "allow"

class MarkCreate(BaseModel):
    race_id: Optional[uuid.UUID] = None
    regatta_id: uuid.UUID
    mark_letter: str = Field(max_length=5)
    mark_type: str = "round_up"
    latitude: float
    longitude: float
    is_robotic: bool = False
    device_id: Optional[str] = None
    class Config:
        extra = "allow"

# Helper per la conversione date
def _parse_datetime(val: Any) -> Optional[datetime.datetime]:
    if not val:
        return None
    if isinstance(val, datetime.datetime):
        return val
    if isinstance(val, str):
        try:
            return datetime.datetime.fromisoformat(val.replace("Z", "+00:00").split("+")[0])
        except Exception:
            return datetime.datetime.utcnow()
    return None

# ============================================================================
# AUTH & PROFILE ENDPOINTS
# ============================================================================

@app.post("/auth/register", summary="Registra Nuovo Utente", tags=["Autenticazione"])
def register(user_data: UserCreate, db: Session = Depends(get_db)):
    existing_user = db.exec(select(User).where(User.email == user_data.email)).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Email già registrata")

    hashed_pw = hash_password(user_data.password)
    new_user = User(
        email=user_data.email,
        hashed_password=hashed_pw,
        full_name=user_data.full_name,
        role="sailor"
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    access_token = create_access_token(data={
        "sub": str(new_user.id),
        "email": new_user.email,
        "role": new_user.role,
        "is_verified": new_user.is_verified
    })
    refresh_token = create_refresh_token(data={"sub": str(new_user.id)})

    return {
        "id": new_user.id,
        "email": new_user.email,
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "role": new_user.role
    }

@app.post("/auth/login", summary="Accesso Utente", tags=["Autenticazione"])
def login(user_data: UserCreate, db: Session = Depends(get_db)):
    user = db.exec(select(User).where(User.email == user_data.email)).first()
    if not user or not verify_password(user_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Credenziali non valide")

    access_token = create_access_token(data={
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "is_verified": user.is_verified
    })
    refresh_token = create_refresh_token(data={"sub": str(user.id)})

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "role": user.role
    }

@app.post("/auth/refresh", summary="Aggiorna Token di Accesso", tags=["Autenticazione"])
def refresh_access_token(payload: RefreshTokenRequest, db: Session = Depends(get_db)):
    token_data = decode_access_token(payload.refresh_token)
    if not token_data or token_data.get("type") != "refresh" or "sub" not in token_data:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, 
            detail="Refresh token non valido o scaduto."
        )

    user_id = token_data["sub"]
    try:
        user_uuid = uuid.UUID(str(user_id))
    except (ValueError, TypeError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token non valido.")

    user = db.exec(select(User).where(User.id == user_uuid)).first()
    if not user or not getattr(user, "is_active", True):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, 
            detail="Utente non trovato o disattivato."
        )

    new_access_token = create_access_token(data={
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "is_verified": user.is_verified
    })
    new_refresh_token = create_refresh_token(data={"sub": str(user.id)})

    return {
        "access_token": new_access_token,
        "refresh_token": new_refresh_token,
        "token_type": "bearer"
    }

@app.post("/auth/forgot-password", summary="Password Dimenticata", tags=["Autenticazione"])
def forgot_password(req: ForgotPasswordRequest, db: Session = Depends(get_db)):
    target_email = req.email.strip().lower()
    user = db.exec(select(User).where(User.email == target_email)).first()
    if not user:
        return {"message": "Se l'indirizzo email è registrato, riceverai a breve le istruzioni di recupero."}

    reset_token = create_password_reset_token(user.email)
    print(f"🔗 LINK DI RESET PASSWORD: http://sail.local/reset-password?token={reset_token}", flush=True)

    return {"message": "Se l'indirizzo email è registrato, riceverai a breve le istruzioni di recupero."}

@app.post("/auth/reset-password", summary="Reimposta Password", tags=["Autenticazione"])
def reset_password(req: ResetPasswordRequest, db: Session = Depends(get_db)):
    email = verify_password_reset_token(req.token)
    if not email:
        raise HTTPException(status_code=400, detail="Il link di recupero è scaduto o non valido.")

    user = db.exec(select(User).where(User.email == email)).first()
    if not user:
        raise HTTPException(status_code=404, detail="Utente non trovato.")

    user.hashed_password = hash_password(req.new_password)
    db.add(user)
    db.commit()
    return {"status": "success", "message": "Password aggiornata con successo!"}

@app.get("/users/me", summary="Recupera Profilo Utente Attuale", tags=["Profilo Utente"])
@app.get("/api/users/me", summary="Recupera Profilo Utente Attuale (API)", tags=["Profilo Utente"])
def get_user_profile(current_user: User = Depends(get_current_user)):
    return {
        "id": str(current_user.id),
        "email": current_user.email,
        "full_name": current_user.full_name or current_user.email.split("@")[0],
        "role": current_user.role,
        "fiv_number": current_user.fiv_number or "FIV-883920",
        "operational_status": current_user.operational_status or "available",
        "avatar_url": current_user.avatar_url
    }

@app.patch("/users/me", summary="Aggiorna Profilo Utente", tags=["Profilo Utente"])
@app.patch("/api/users/me", summary="Aggiorna Profilo Utente (API)", tags=["Profilo Utente"])
def update_user_profile(
    data: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if data.full_name is not None:
        current_user.full_name = data.full_name
    if data.fiv_number is not None:
        current_user.fiv_number = data.fiv_number
    if data.operational_status is not None:
        current_user.operational_status = data.operational_status

    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    return get_user_profile(current_user)

@app.post("/users/me/avatar", summary="Carica Avatar Utente", tags=["Profilo Utente"])
@app.post("/api/users/me/avatar", summary="Carica Avatar Utente (API)", tags=["Profilo Utente"])
def upload_user_avatar(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Il file deve essere un'immagine valida")

    ext = file.filename.split(".")[-1]
    filename = f"avatar_{current_user.id}_{uuid.uuid4().hex[:8]}.{ext}"
    file_path = os.path.join("uploads", "avatars", filename)

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    current_user.avatar_url = f"/uploads/avatars/{filename}"
    db.add(current_user)
    db.commit()
    db.refresh(current_user)

    return get_user_profile(current_user)

# ============================================================================
# REGISTRAZIONE, EQUIPAGGIO E PAGAMENTI
# ============================================================================

@app.post("/registrations", summary="Registra Barca per Regata", tags=["Iscrizioni"])
def create_registration(
    reg: RegistrationCreate, 
    current_user: User = Depends(get_current_user), 
    db: Session = Depends(get_db)
):
    regatta = db.exec(select(Regatta).where(Regatta.id == reg.regatta_id)).first()
    if not regatta:
        raise HTTPException(status_code=404, detail="Regata non trovata")

    existing_entries = db.exec(
        select(Registration).where(Registration.regatta_id == reg.regatta_id)
    ).all()

    if regatta.max_boats is not None and len(existing_entries) >= regatta.max_boats:
        raise HTTPException(
            status_code=400, 
            detail=f"Numero massimo di barche iscritte raggiunto ({regatta.max_boats}/{regatta.max_boats} max)."
        )

    new_reg = Registration(
        regatta_id=reg.regatta_id,
        user_id=current_user.id,
        boat_class=reg.boat_class,
        hull_number=reg.hull_number,
        sail_number=reg.sail_number,
        skipper_name=reg.skipper_name,
        crew_names=reg.crew_names,
        signature_hash=reg.signature_hash,
        status="confirmed"
    )
    db.add(new_reg)
    db.commit()
    db.refresh(new_reg)

    if reg.crew_members:
        for member in reg.crew_members:
            crew = CrewMember(
                registration_id=new_reg.id,
                full_name=member.name,
                email=member.email,
                phone=member.phone,
                role=member.role,
                status="confirmed"
            )
            db.add(crew)
        db.commit()

    return new_reg

@app.delete(
    "/registrations/{registration_id}",
    summary="Elimina Iscrizione",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["Iscrizioni"]
)
def delete_registration(
    registration_id: uuid.UUID, 
    current_user: User = Depends(require_role(["admin", "club_manager", "race_official"])), 
    db: Session = Depends(get_db)
):
    db_registration = db.exec(select(Registration).where(Registration.id == registration_id)).first()
    if not db_registration:
        raise HTTPException(status_code=404, detail="Iscrizione non trovata nel database")
    
    db.delete(db_registration)
    db.commit()
    return None

@app.get("/registrations/regatta/{regatta_id}/entries", summary="Ottieni Iscrizioni Regata", tags=["Iscrizioni"])
def get_regatta_entries(regatta_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    registrations = db.exec(
        select(Registration).where(Registration.regatta_id == regatta_id)
    ).all()

    entries = []
    for r in registrations:
        crew_list = db.exec(
            select(CrewMember).where(CrewMember.registration_id == r.id)
        ).all()

        entries.append({
            "id": str(r.id),
            "sail_number": r.sail_number,
            "boat_class": r.boat_class,
            "hull_number": r.hull_number,
            "skipper_name": r.skipper_name,
            "status": r.status,
            "registered_at": str(r.created_at) if r.created_at else None,
            "crew_count": len(crew_list),
            "crew_members": [
                {
                    "id": str(c.id),
                    "name": c.full_name,
                    "email": c.email,
                    "phone": c.phone,
                    "role": c.role,
                    "status": c.status
                } for c in crew_list
            ]
        })

    return {"entries": entries}

@app.get("/registrations/user/{user_id}", summary="Ottieni Iscrizioni Utente", tags=["Iscrizioni"])
def get_user_registrations(user_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user_id != current_user.id and current_user.role not in ["admin", "club_manager", "race_official"]:
        raise HTTPException(status_code=403, detail="Non autorizzato a vedere queste iscrizioni")
    statement = select(Registration).where(Registration.user_id == user_id)
    registrations = db.exec(statement).all()
    return {"registrations": registrations}

@app.post("/payments", summary="Elabora Pagamento", tags=["Pagamenti"])
def process_payment(
    payment: PaymentRequest, 
    current_user: User = Depends(get_current_user), 
    db: Session = Depends(get_db)
):
    transaction = PaymentTransaction(
        user_id=current_user.id,
        amount=payment.amount,
        payment_method=payment.payment_method,
        status="success",
        transaction_date=datetime.datetime.utcnow()
    )
    db.add(transaction)
    db.commit()
    db.refresh(transaction)

    created_registration_id = None

    if payment.registration_data:
        reg_data = payment.registration_data
        regatta = db.exec(select(Regatta).where(Regatta.id == reg_data.get("regatta_id"))).first()
        
        if regatta:
            existing_entries = db.exec(
                select(Registration).where(Registration.regatta_id == regatta.id)
            ).all()

            if regatta.max_boats is not None and len(existing_entries) >= regatta.max_boats:
                raise HTTPException(
                    status_code=400, 
                    detail=f"Numero massimo di barche iscritte raggiunto ({regatta.max_boats}/{regatta.max_boats} max)."
                )

            new_reg = Registration(
                regatta_id=regatta.id,
                user_id=current_user.id,
                boat_class=reg_data.get("boat_class"),
                hull_number=reg_data.get("hull_number"),
                sail_number=reg_data.get("sail_number"),
                skipper_name=reg_data.get("skipper_name"),
                crew_names=reg_data.get("crew_names"),
                signature_hash=reg_data.get("signature_hash", "pendingsig"),
                registration_fee=payment.amount,
                payment_status="completed" if payment.amount > 0 or payment.payment_method in ["free", "cash_on_delivery"] else "pending",
                status="confirmed"
            )
            db.add(new_reg)
            db.commit()
            db.refresh(new_reg)
            created_registration_id = str(new_reg.id)

            crew_members = reg_data.get("crew_members", [])
            for member in crew_members:
                crew = CrewMember(
                    registration_id=new_reg.id,
                    full_name=member.get("name"),
                    email=member.get("email"),
                    phone=member.get("phone"),
                    role=member.get("role", "crew"),
                    status="confirmed"
                )
                db.add(crew)
            db.commit()

            transaction.registration_id = new_reg.id
            db.add(transaction)
            db.commit()

    return {
        "status": "success", 
        "transaction_id": str(transaction.id),
        "registration_id": created_registration_id
    }

# ============================================================================
# REGATE E PROTESTE ENDPOINTS
# ============================================================================

@app.get("/regattas", summary="Elenco Regate", tags=["Regate"])
def list_regattas(
    status: Optional[str] = Query(None, description="Filtra per stato regata"),
    organizer_id: Optional[uuid.UUID] = Query(None, description="Filtra per ID organizzatore/club"),
    db: Session = Depends(get_db),
):
    statement = select(Regatta)
    if status:
        statement = statement.where(Regatta.status == status)
    if organizer_id:
        statement = statement.where(Regatta.organizer_id == organizer_id)
    
    statement = statement.order_by(Regatta.start_date.desc())
    regattas = db.exec(statement).all()
    return {"regattas": regattas}

@app.post("/regattas", summary="Crea Regata", tags=["Regate"])
def create_regatta(
    data: RegattaCreateSchema,
    current_user: User = Depends(require_role(["admin", "club_manager"])),
    db: Session = Depends(get_db)
):
    organizer_input = str(data.organizer_id).strip()
    club = None
    try:
        organizer_uuid = uuid.UUID(organizer_input)
        club = db.exec(select(Club).where(Club.id == organizer_uuid)).first()
    except (ValueError, TypeError):
        pass

    if not club:
        club = db.exec(
            select(Club).where(
                (Club.federation_code == organizer_input) | (Club.name == organizer_input)
            )
        ).first()

    if not club:
        club = db.exec(select(Club)).first()
        if not club:
            club = Club(name=organizer_input or "Club Principale", email="club@example.com")
            db.add(club)
            db.commit()
            db.refresh(club)

    parsed_start = _parse_datetime(data.start_date) or datetime.datetime.utcnow()
    parsed_end = _parse_datetime(data.end_date) or (parsed_start + datetime.timedelta(days=3))

    new_regatta = Regatta(
        name=data.name,
        code=data.code or "REG",
        organizer_id=club.id,
        start_date=parsed_start,
        end_date=parsed_end,
        scoring_class=data.scoring_class or "ORC",
        latitude=data.latitude,
        longitude=data.longitude,
        entry_fee=data.entry_fee or 0.0,
        max_boats=data.max_boats,
        status=data.status or "planning"
    )
    db.add(new_regatta)
    db.commit()
    db.refresh(new_regatta)
    return {"id": str(new_regatta.id), "name": new_regatta.name}

@app.get("/regattas/{regatta_id}", summary="Ottieni Dettaglio Regata", tags=["Regate"])
def get_regatta(regatta_id: uuid.UUID, db: Session = Depends(get_db)):
    regatta = db.exec(select(Regatta).where(Regatta.id == regatta_id)).first()
    if not regatta:
        raise HTTPException(status_code=404, detail="Regata non trovata")
    return {"regatta": regatta}

@app.put("/regattas/{regatta_id}", summary="Aggiorna Regata", tags=["Regate"])
def update_regatta(
    regatta_id: uuid.UUID,
    data: RegattaUpdateSchema,
    current_user: User = Depends(require_role(["admin", "club_manager"])),
    db: Session = Depends(get_db)
):
    regatta = db.exec(select(Regatta).where(Regatta.id == regatta_id)).first()
    if not regatta:
        raise HTTPException(status_code=404, detail="Regata non trovata")

    update_dict = data.dict(exclude_unset=True)
    
    if "start_date" in update_dict and update_dict["start_date"] is not None:
        update_dict["start_date"] = _parse_datetime(update_dict["start_date"])
    if "end_date" in update_dict and update_dict["end_date"] is not None:
        update_dict["end_date"] = _parse_datetime(update_dict["end_date"])

    if "organizer_id" in update_dict and update_dict["organizer_id"]:
        org_str = str(update_dict["organizer_id"])
        try:
            club = db.exec(select(Club).where(Club.id == uuid.UUID(org_str))).first()
            if club:
                update_dict["organizer_id"] = club.id
            else:
                del update_dict["organizer_id"]
        except Exception:
            del update_dict["organizer_id"]

    for key, value in update_dict.items():
        setattr(regatta, key, value)

    db.commit()
    db.refresh(regatta)
    return {"id": str(regatta.id), "name": regatta.name}

@app.delete("/regattas/{regatta_id}", summary="Elimina Regata", status_code=status.HTTP_204_NO_CONTENT, tags=["Regate"])
def delete_regatta(
    regatta_id: uuid.UUID,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    regatta = db.exec(select(Regatta).where(Regatta.id == regatta_id)).first()
    if not regatta:
        raise HTTPException(status_code=404, detail="Regata non trovata")
    
    db.delete(regatta)
    db.commit()
    return {"status": "deleted"}

@app.get("/regattas/{regatta_id}/protests", summary="Ottieni Proteste Regata", tags=["Proteste"])
def get_regatta_protests(regatta_id: uuid.UUID, db: Session = Depends(get_db)):
    statement = select(Protest).where(Protest.regatta_id == regatta_id).order_by(Protest.created_at.desc())
    protests = db.exec(statement).all()
    
    result = []
    for p in protests:
        protestor_reg = db.exec(select(Registration).where(Registration.id == p.protestor_registration_id)).first()
        protestee_reg = db.exec(select(Registration).where(Registration.id == p.protestee_registration_id)).first()
        
        protested_name = "Barca Reclamata"
        if protestee_reg:
            protested_name = f"{protestee_reg.sail_number} ({protestee_reg.skipper_name})" if protestee_reg.skipper_name else protestee_reg.sail_number

        raw_desc = p.description or ""
        incident_time_str = "Non specificato"
        clean_desc = raw_desc

        if raw_desc.startswith("[Orario:"):
            parts = raw_desc.split("]\n", 1)
            incident_time_str = parts[0].replace("[Orario:", "").strip()
            clean_desc = parts[1] if len(parts) > 1 else ""

        result.append({
            "id": str(p.id),
            "regatta_id": str(p.regatta_id),
            "protesting_boat_name": protestor_reg.sail_number if protestor_reg else "Concorrente",
            "protested_boat_name": protested_name,
            "rule_infringed": p.rule_broken or "RRS",
            "incident_description": clean_desc,
            "incident_time": incident_time_str,
            "status": p.status or "pending",
            "jury_decision": p.decision,
            "filed_at": str(p.submitted_at or p.created_at)
        })
    return {"protests": result}

@app.post("/regattas/{regatta_id}/protests", summary="Crea Protesta", tags=["Proteste"])
def create_protest(
    regatta_id: uuid.UUID,
    protest_data: ProtestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    regatta = db.exec(select(Regatta).where(Regatta.id == regatta_id)).first()
    if not regatta:
        raise HTTPException(status_code=404, detail="Regata non trovata")

    user_reg = db.exec(
        select(Registration).where(
            Registration.regatta_id == regatta_id,
            Registration.user_id == current_user.id
        )
    ).first()

    if not user_reg:
        user_reg = db.exec(
            select(Registration)
            .join(User, Registration.user_id == User.id)
            .where(
                Registration.regatta_id == regatta_id,
                (User.email == current_user.email) | (Registration.skipper_name.ilike(f"%{current_user.full_name}%"))
            )
        ).first()

    is_staff = current_user.role in ["admin", "club_manager", "race_official", "jury"]

    if not user_reg and not is_staff:
        raise HTTPException(
            status_code=400,
            detail="Impossibile: l'utente skipper non ha mai partecipato alla regata."
        )

    protestor_reg_id = user_reg.id if user_reg else None
    target_boat = protest_data.protested_boat_id or protest_data.protested_boat_name
    protestee_reg = None
    
    all_regs = db.exec(select(Registration).where(Registration.regatta_id == regatta_id)).all()
    if target_boat:
        for reg in all_regs:
            if (str(reg.id) == str(target_boat) or 
                target_boat.lower() in reg.sail_number.lower() or 
                (reg.skipper_name and target_boat.lower() in reg.skipper_name.lower())):
                protestee_reg = reg
                break

    if not protestee_reg and all_regs:
        for reg in all_regs:
            if not user_reg or reg.id != user_reg.id:
                protestee_reg = reg
                break

    if not protestee_reg:
        raise HTTPException(
            status_code=400,
            detail="Seleziona una barca protestata valida dal menu a tendina."
        )

    desc_text = protest_data.incident_description or protest_data.description or "Nessuna descrizione"
    time_text = protest_data.incident_time or "Non specificato"
    full_description = f"[Orario: {time_text}]\n{desc_text}"

    new_protest = Protest(
        regatta_id=regatta_id,
        user_id=current_user.id,
        protestor_registration_id=protestor_reg_id,
        protestee_registration_id=protestee_reg.id,
        rule_broken=protest_data.rule_infringed or protest_data.rule_broken or "RRS",
        description=full_description,
        evidence_timestamp=datetime.datetime.utcnow(),
        status="pending"
    )
    db.add(new_protest)
    db.commit()
    db.refresh(new_protest)
    
    return {
        "status": "success", 
        "protest_id": str(new_protest.id), 
        "boat_associated": user_reg.sail_number if user_reg else "Staff"
    }

@app.put("/protests/{protest_id}", summary="Aggiorna Verdetto Protesta", tags=["Proteste"])
def update_protest_jury(
    protest_id: uuid.UUID,
    update_data: ProtestUpdateSchema,
    current_user: User = Depends(require_role(["admin", "club_manager", "race_official", "jury"])),
    db: Session = Depends(get_db)
):
    protest = db.exec(select(Protest).where(Protest.id == protest_id)).first()
    if not protest:
        raise HTTPException(status_code=404, detail="Protesta non trovata.")

    verdict_text = update_data.decision or update_data.jury_decision or ""

    if hasattr(protest, "status"):
        protest.status = update_data.status
    if hasattr(protest, "decision"):
        protest.decision = verdict_text
    if hasattr(protest, "jury_decision"):
        protest.jury_decision = verdict_text
    if hasattr(protest, "decision_text"):
        protest.decision_text = verdict_text
    if hasattr(protest, "decided_at"):
        protest.decided_at = datetime.datetime.utcnow()

    db.add(protest)
    db.commit()
    db.refresh(protest)
    return {"status": "success", "message": "Verdetto registrato con successo."}

# ============================================================================
# CLUB ENDPOINTS
# ============================================================================

@app.get("/clubs", summary="Elenco Club Velici", tags=["Club Velici"])
def list_clubs(db: Session = Depends(get_db)):
    statement = select(Club).order_by(Club.name)
    clubs = db.exec(statement).all()
    return {"clubs": clubs}

@app.post("/clubs", summary="Crea Club Velico", tags=["Club Velici"])
def create_club(
    data: ClubCreateSchema,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    new_club = Club(**data.dict())
    db.add(new_club)
    db.commit()
    db.refresh(new_club)
    return {"id": str(new_club.id), "name": new_club.name}

@app.get("/clubs/{club_id}", summary="Ottieni Dettaglio Club", tags=["Club Velici"])
def get_club(club_id: uuid.UUID, db: Session = Depends(get_db)):
    club = db.exec(select(Club).where(Club.id == club_id)).first()
    if not club:
        raise HTTPException(status_code=404, detail="Club non trovato")
    return {"club": club}

@app.put("/clubs/{club_id}", summary="Aggiorna Club Velico", tags=["Club Velici"])
def update_club(
    club_id: uuid.UUID,
    data: ClubUpdateSchema,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    club = db.exec(select(Club).where(Club.id == club_id)).first()
    if not club:
        raise HTTPException(status_code=404, detail="Club non trovato")
    
    for key, value in data.dict(exclude_unset=True).items():
        setattr(club, key, value)
    db.commit()
    db.refresh(club)
    return {"id": str(club.id), "name": club.name}

@app.delete("/clubs/{club_id}", summary="Elimina Club Velico", status_code=status.HTTP_204_NO_CONTENT, tags=["Club Velici"])
def delete_club(
    club_id: uuid.UUID,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    club = db.exec(select(Club).where(Club.id == club_id)).first()
    if not club:
        raise HTTPException(status_code=404, detail="Club non trovato")
    
    db.delete(club)
    db.commit()
    return {"status": "deleted"}

@app.get("/clubs/{club_id}/members", summary="Ottieni Membri Club", tags=["Club Velici"])
def get_club_members(club_id: uuid.UUID, db: Session = Depends(get_db)):
    statement = select(ClubMembership).where(ClubMembership.club_id == club_id)
    memberships = db.exec(statement).all()
    return {"memberships": memberships}

@app.post("/clubs/{club_id}/members", summary="Aggiungi Membro Club", tags=["Club Velici"])
def add_club_member(
    club_id: uuid.UUID,
    data: dict,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    membership = ClubMembership(club_id=club_id, user_id=data["user_id"], role=data.get("role", "member"))
    db.add(membership)
    db.commit()
    db.refresh(membership)
    return {"id": str(membership.id), "user_id": str(membership.user_id)}

@app.delete("/clubs/{club_id}/members/{membership_id}", summary="Rimuovi Membro Club", status_code=status.HTTP_204_NO_CONTENT, tags=["Club Velici"])
def remove_club_member(
    club_id: uuid.UUID,
    membership_id: uuid.UUID,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    membership = db.exec(select(ClubMembership).where(ClubMembership.id == membership_id)).first()
    if not membership or str(membership.club_id) != str(club_id):
        raise HTTPException(status_code=404, detail="Associazione non trovata")
    
    db.delete(membership)
    db.commit()
    return {"status": "deleted"}

# ============================================================================
# AVVISI E NOTIFICHE
# ============================================================================

@app.get("/notices", summary="Ottieni Avvisi Bacheca", tags=["Avvisi"])
def get_notices(db: Session = Depends(get_db)):
    statement = select(NoticeBoardNotice).order_by(NoticeBoardNotice.published_at.desc())
    return db.exec(statement).all()

@app.post("/notices", summary="Crea Avviso Bacheca", tags=["Avvisi"])
def create_notice(
    data: NoticeCreateSchema,
    current_user: User = Depends(require_role(["admin", "club_manager"])),
    db: Session = Depends(get_db)
):
    new_notice = NoticeBoardNotice(
        **data.dict(),
        published_by=current_user.id,
        is_active=False
    )
    db.add(new_notice)
    db.commit()
    db.refresh(new_notice)
    return new_notice

@app.post("/notices/{notice_id}/publish", summary="Pubblica Avviso Bacheca", tags=["Avvisi"])
def publish_notice(
    notice_id: uuid.UUID,
    current_user: User = Depends(require_role(["admin", "club_manager"])),
    db: Session = Depends(get_db)
):
    notice = db.exec(select(NoticeBoardNotice).where(NoticeBoardNotice.id == notice_id)).first()
    if not notice:
        raise HTTPException(status_code=404, detail="Avviso non trovato")
    
    notice.is_active = True
    notice.published_at = datetime.datetime.utcnow()
    db.add(notice)
    db.commit()
    db.refresh(notice)
    return {"status": "success", "message": "Avviso pubblicato ufficialmente.", "notice": notice}

@app.get("/notification-preferences", summary="Ottieni Preferenze Notifiche", tags=["Notifiche"])
def get_notification_preferences(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    statement = select(UserNotificationPreference).where(UserNotificationPreference.user_id == current_user.id)
    prefs = db.exec(statement).first()
    if not prefs:
        return {"app_notifications_enabled": True, "whatsapp_enabled": False, "sms_enabled": False}
    return {
        "app_notifications_enabled": prefs.app_notifications_enabled,
        "whatsapp_enabled": prefs.whatsapp_enabled,
        "sms_enabled": prefs.sms_enabled,
        "notification_phone": prefs.notification_phone,
        "quiet_hours_start": prefs.quiet_hours_start,
    }

@app.put("/notification-preferences", summary="Aggiorna Preferenze Notifiche", tags=["Notifiche"])
def update_notification_preferences(
    preferences: NotificationPreferenceUpdate, 
    current_user: User = Depends(get_current_user), 
    db: Session = Depends(get_db)
):
    statement = select(UserNotificationPreference).where(UserNotificationPreference.user_id == current_user.id)
    prefs = db.exec(statement).first()
    if not prefs:
        prefs = UserNotificationPreference(user_id=current_user.id)
        db.add(prefs)
    
    prefs.app_notifications_enabled = preferences.app_notifications_enabled
    prefs.whatsapp_enabled = preferences.whatsapp_enabled
    prefs.sms_enabled = preferences.sms_enabled
    prefs.notification_phone = preferences.notification_phone
    prefs.quiet_hours_start = preferences.quiet_hours_start
    
    db.commit()
    return {"status": "success"}

# ============================================================================
# RATING E CERTIFICATI ORC/IRC
# ============================================================================

@app.get("/ratings/orc", summary="Consulta Rating ORC", tags=["Rating"])
def lookup_orc_rating(sail_number: str, db: Session = Depends(get_db)):
    if not sail_number or len(sail_number) < 3:
        raise HTTPException(status_code=400, detail="Numero di vela non valido")
    seed = sum(ord(c) for c in sail_number.upper())
    return {
        "sail_number": sail_number.upper(),
        "orc": round(0.8 + (seed % 150) / 100, 3),
        "irc": round(0.75 + (seed % 200) / 100, 3),
        "phrf": round(15 + (seed % 40), 1),
    }

# ============================================================================
# GESTIONE GARE E CRONOMETRAGGIO TATTICO
# ============================================================================

@app.get("/regattas/{regatta_id}/races", summary="Ottieni Gare Regata", tags=["Regate"])
def get_regatta_races(regatta_id: uuid.UUID, db: Session = Depends(get_db)):
    statement = select(Race).where(Race.regatta_id == regatta_id)
    races = db.exec(statement).all()
    return {"races": races}

@app.get("/tactical/time-to-burn", summary="Calcola Tempo Residuo", tags=["Pannello Tattico"])
def get_time_to_burn(
    registration_id: uuid.UUID, 
    current_lat: float, 
    current_lon: float, 
    current_sog: float, 
    current_heading: float, 
    race_id: uuid.UUID, 
    db: Session = Depends(get_db)
):
    reg = db.exec(select(Registration).where(Registration.id == registration_id)).first()
    race = db.exec(select(Race).where(Race.id == race_id)).first()
    start_line = db.exec(select(StartLine).where(StartLine.race_id == race_id)).first()

    if not reg or not race or not start_line:
        raise HTTPException(status_code=404, detail="Dati necessari non trovati")

    engine = TacticalTimingEngine(
        start_line=TimingStartLine(
            committee_boat_lat=start_line.p1_latitude,
            committee_boat_lon=start_line.p1_longitude,
            pin_boat_lat=start_line.p2_latitude,
            pin_boat_lon=start_line.p2_longitude
        ),
        race_timing=RaceTiming(start_time=race.scheduled_start)
    )

    boat_state = {
        "latitude": current_lat,
        "longitude": current_lon,
        "heading_true": current_heading,
        "sog_knots": current_sog,
        "vmg_upwind": current_sog * 0.8,
        "vmg_downwind": current_sog * 1.1
    }

    from backend.algorithms.tactical_timing import BoatState
    result = engine.calculate_time_to_burn(BoatState(**boat_state), datetime.datetime.utcnow())
    return result

@app.get("/tactical/ocs-status", summary="Verifica Stato OCS", tags=["Pannello Tattico"])
def get_ocs_status(
    registration_id: uuid.UUID,
    current_lat: float,
    current_lon: float,
    race_id: uuid.UUID,
    db: Session = Depends(get_db)
):
    reg = db.exec(select(Registration).where(Registration.id == registration_id)).first()
    start_line = db.exec(select(StartLine).where(StartLine.race_id == race_id)).first()

    if not reg or not start_line:
        raise HTTPException(status_code=404, detail="Dati non trovati")

    result = check_ocs_violation(
        current_lat, current_lon,
        start_line.p1_latitude, start_line.p1_longitude,
        start_line.p2_latitude, start_line.p2_longitude
    )
    return result

@app.post("/scoring/calculate-results", summary="Calcola Risultati Gara", tags=["Classifiche"])
async def calculate_race_results(request: ScoringRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    service = ScoringService(db)
    try:
        results = await service.calculate_race_results(
            regatta_id=request.regatta_id,
            boat_times=request.boat_times,
            start_time=request.start_time
        )
        return {"status": "success", "results": results}
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/scoring/calculate-wrs", summary="Calcola Classifica WRS", tags=["Classifiche"])
def calculate_wrs(
    payload: CalculateWRSRequest,
    current_user: Optional[User] = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if not payload.finished_boats:
        raise HTTPException(status_code=400, detail="Nessuna barca fornita per la classifica.")

    try:
        boats_list = [boat.dict() for boat in payload.finished_boats]
        leaderboard = calculate_official_leaderboard(boats_list)
        return {"leaderboard": leaderboard}
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Errore calcolo ORC: {str(e)}")

@app.get("/standings/{regatta_id}", summary="Ottieni Classifica Regata", tags=["Classifiche"])
def get_regatta_standings(regatta_id: uuid.UUID, db: Session = Depends(get_db)):
    statement = select(RegattaStandings).where(RegattaStandings.regatta_id == regatta_id)
    standings = db.exec(statement).all()
    return standings

# ============================================================================
# GESTIONE BOE/MARCHE DI GOLO
# ============================================================================

@app.get("/regattas/{regatta_id}/marks", summary="Ottieni Boe Regata", tags=["Boe"])
def get_regatta_marks(
    regatta_id: uuid.UUID,
    race_id: Optional[uuid.UUID] = Query(None, description="Filtra per ID gara"),
    db: Session = Depends(get_db)
):
    statement = select(Mark).where(Mark.regatta_id == regatta_id)
    if race_id:
        statement = statement.where(Mark.race_id == race_id)
    marks = db.exec(statement).all()
    return {"marks": marks}

@app.post("/regattas/{regatta_id}/marks", summary="Crea Boa Regata", tags=["Boe"])
def create_mark(
    regatta_id: uuid.UUID,
    mark_data: MarkCreate,
    current_user: User = Depends(require_role(["admin", "club_manager", "race_official"])),
    db: Session = Depends(get_db)
):
    regatta = db.exec(select(Regatta).where(Regatta.id == regatta_id)).first()
    if not regatta:
        raise HTTPException(status_code=404, detail="Regata non trovata")
    
    new_mark = Mark(
        race_id=mark_data.race_id,
        regatta_id=regatta_id,
        mark_letter=mark_data.mark_letter,
        mark_type=mark_data.mark_type,
        latitude=mark_data.latitude,
        longitude=mark_data.longitude,
        is_robotic=mark_data.is_robotic,
        device_id=mark_data.device_id
    )
    db.add(new_mark)
    db.commit()
    db.refresh(new_mark)
    return new_mark

@app.delete("/marks/{mark_id}", summary="Elimina Boa Regata", status_code=status.HTTP_204_NO_CONTENT, tags=["Boe"])
def delete_mark(
    mark_id: uuid.UUID,
    current_user: User = Depends(require_role(["admin", "club_manager", "race_official"])),
    db: Session = Depends(get_db)
):
    mark = db.exec(select(Mark).where(Mark.id == mark_id)).first()
    if not mark:
        raise HTTPException(status_code=404, detail="Boa non trovata")
    
    db.delete(mark)
    db.commit()
    return {"status": "deleted"}

# ============================================================================
# ROUTE DASHBOARD (Senza le rotte Arrivi/Finishes)
# ============================================================================

from backend.api.dashboard_api import register_dashboard_routes

register_dashboard_routes(app)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)