import os
import shutil
import uuid
import datetime
from typing import List, Optional

from fastapi import FastAPI, Depends, HTTPException, status, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlmodel import Session, select, SQLModel

from backend.database import get_db
from backend.auth import (
    create_access_token,
    get_current_user,
    decode_access_token,
    hash_password,
    verify_password,
    create_password_reset_token,
    verify_password_reset_token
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
    RaceResult,
    Protest,
    Club,
    ClubMembership
)
from backend.algorithms.tactical_timing import TacticalTimingEngine, StartLine as TimingStartLine, RaceTiming
from backend.algorithms.ocs_detection import check_ocs_violation
from backend.services.scoring_service import ScoringService

app = FastAPI(title="Regatta Management Platform API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Cartella di upload per immagini profilo
UPLOAD_DIR = "uploads/avatars"
os.makedirs(UPLOAD_DIR, exist_ok=True)
app.mount("/static/avatars", StaticFiles(directory=UPLOAD_DIR), name="avatars")

# ============================================================================
# SCHEMAS
# ============================================================================

class UserCreate(BaseModel):
    email: str
    password: str
    full_name: Optional[str] = None

class ForgotPasswordRequest(BaseModel):
    email: str

class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str

class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    fiv_number: Optional[str] = None
    operational_status: Optional[str] = None

class CrewMemberItem(BaseModel):
    name: str
    email: str
    phone: Optional[str] = None
    role: str = "crew"

class RegistrationCreate(BaseModel):
    regatta_id: uuid.UUID
    boat_name: str = "Senza Nome"
    boat_class: str
    hull_number: Optional[str] = None
    sail_number: str
    skipper_name: str
    crew_names: Optional[str] = None
    crew_members: Optional[List[CrewMemberItem]] = []
    signature_hash: str

class RatingLookupRequest(BaseModel):
    sail_number: str

class CertificateUploadResponse(BaseModel):
    url: str
    filename: str
    file_size: int
    content_type: str

class PaymentRequest(BaseModel):
    payment_method: str
    amount: float
    client_secret: str

class NotificationPreferenceUpdate(BaseModel):
    app_notifications_enabled: bool = True
    whatsapp_enabled: bool = False
    sms_enabled: bool = False
    notification_phone: Optional[str] = None
    quiet_hours_start: Optional[int] = 22

class ScoringRequest(BaseModel):
    race_id: uuid.UUID
    regatta_code: str

class MarkCreate(BaseModel):
    race_id: Optional[uuid.UUID] = None
    regatta_id: uuid.UUID
    mark_letter: str = Field(max_length=5)
    mark_type: str = "round_up"
    latitude: float
    longitude: float
    is_robotic: bool = False
    device_id: Optional[str] = None

class MarkUpdate(BaseModel):
    mark_letter: Optional[str] = None
    mark_type: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    is_robotic: Optional[bool] = None
    device_id: Optional[str] = None

class MarkResponse(BaseModel):
    id: uuid.UUID
    race_id: Optional[uuid.UUID] = None
    regatta_id: uuid.UUID
    mark_letter: str
    mark_type: str
    latitude: float
    longitude: float
    is_robotic: bool = False
    device_id: Optional[str] = None
    current_latitude: Optional[float] = None
    current_longitude: Optional[float] = None
    battery_level: Optional[int] = None
    last_heartbeat: Optional[datetime.datetime] = None

# ============================================================================
# AUTH & PROFILE ENDPOINTS
# ============================================================================

@app.post("/auth/register")
def register(user_data: UserCreate, db: Session = Depends(get_db)):
    existing_user = db.exec(select(User).where(User.email == user_data.email)).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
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

    token = create_access_token(data={
        "sub": str(new_user.id),
        "email": new_user.email,
        "role": new_user.role,
        "is_verified": new_user.is_verified
    })

    return {
        "id": new_user.id,
        "email": new_user.email,
        "access_token": token,
        "token_type": "bearer"
    }

@app.post("/auth/login")
def login(user_data: UserCreate, db: Session = Depends(get_db)):
    user = db.exec(select(User).where(User.email == user_data.email)).first()
    if not user or not verify_password(user_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_access_token(data={
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "is_verified": user.is_verified
    })
    return {"access_token": token, "token_type": "bearer"}

# --- ENDPOINT FORGOT / RESET PASSWORD ---

@app.post("/auth/forgot-password")
@app.post("/api/v1/auth/forgot-password")
def forgot_password(req: ForgotPasswordRequest, db: Session = Depends(get_db)):
    target_email = req.email.strip().lower()
    user = db.exec(select(User).where(User.email == target_email)).first()
    
    if not user:
        return {"message": "Se l'indirizzo email è registrato, riceverai a breve le istruzioni di recupero."}
    
    reset_token = create_password_reset_token(user.email)
    reset_link = f"http://localhost:5173/reset-password?token={reset_token}"
    
    print("\n" + "=" * 75)
    print(f"🔑 [RECUPERO PASSWORD] Utente: {user.email}")
    print(f"🔗 Link di Reimpostazione: {reset_link}")
    print("=" * 75 + "\n")
    
    return {"message": "Se l'indirizzo email è registrato, riceverai a breve le istruzioni di recupero."}

@app.post("/auth/reset-password")
@app.post("/api/v1/auth/reset-password")
def reset_password(req: ResetPasswordRequest, db: Session = Depends(get_db)):
    email = verify_password_reset_token(req.token)
    if not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Il link di recupero è scaduto o non valido. Richiedine uno nuovo."
        )

    user = db.exec(select(User).where(User.email == email)).first()
    if not user:
        raise HTTPException(status_code=404, detail="Utente non trovato.")

    if len(req.new_password) < 6:
        raise HTTPException(status_code=400, detail="La password deve contenere almeno 6 caratteri.")

    user.hashed_password = hash_password(req.new_password)
    user.updated_at = datetime.datetime.utcnow()
    
    db.add(user)
    db.commit()
    db.refresh(user)

    return {"status": "success", "message": "Password aggiornata con successo! Ora puoi accedere."}

# --- ENDPOINT GESTIONE PROFILO ---

@app.get("/api/v1/users/me")
@app.get("/users/me")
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

@app.patch("/api/v1/users/me")
@app.patch("/users/me")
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

@app.post("/api/v1/users/me/avatar")
@app.post("/users/me/avatar")
def upload_user_avatar(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Il file deve essere un'immagine valida")

    ext = file.filename.split(".")[-1]
    filename = f"avatar_{current_user.id}_{uuid.uuid4().hex[:8]}.{ext}"
    file_path = os.path.join(UPLOAD_DIR, filename)

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    current_user.avatar_url = f"/static/avatars/{filename}"
    db.add(current_user)
    db.commit()
    db.refresh(current_user)

    return get_user_profile(current_user)

# ============================================================================
# REGISTRATION, CREW & PAYMENTS
# ============================================================================

@app.post("/registrations")
def create_registration(
    reg: RegistrationCreate, 
    current_user: User = Depends(get_current_user), 
    db: Session = Depends(get_db)
):
    regatta = db.exec(select(Regatta).where(Regatta.id == reg.regatta_id)).first()
    if not regatta:
        raise HTTPException(status_code=404, detail="Regatta not found")

    new_reg = Registration(
        regatta_id=reg.regatta_id,
        user_id=current_user.id,
        boat_name=reg.boat_name,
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

@app.get("/registrations/regatta/{regatta_id}/entries")
def get_regatta_entries(regatta_id: uuid.UUID, db: Session = Depends(get_db)):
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
            "boat_name": r.boat_name,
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

@app.post("/registrations/{registration_id}/crew")
def add_crew_member_to_registration(
    registration_id: uuid.UUID,
    member: CrewMemberItem,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    reg = db.exec(select(Registration).where(Registration.id == registration_id)).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found")
    
    if reg.user_id != current_user.id and current_user.role not in ["admin", "race_official"]:
        raise HTTPException(status_code=403, detail="Permission denied")

    new_crew = CrewMember(
        registration_id=registration_id,
        full_name=member.name,
        email=member.email,
        phone=member.phone,
        role=member.role,
        status="invited"
    )
    db.add(new_crew)
    db.commit()
    db.refresh(new_crew)
    return new_crew

@app.post("/payments")
def process_payment(payment: PaymentRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    transaction = PaymentTransaction(
        user_id=current_user.id,
        amount=payment.amount,
        payment_method=payment.payment_method,
        status="success",
        transaction_date=datetime.datetime.utcnow()
    )
    db.add(transaction)
    db.commit()
    return {"status": "success", "transaction_id": transaction.id}

# ============================================================================
# REGATTA ENDPOINTS
# ============================================================================

@app.get("/regattas")
def list_regattas(
    status: Optional[str] = None,
    organizer_id: Optional[uuid.UUID] = None,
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

@app.post("/regattas", status_code=201)
def create_regatta(data: dict, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role not in ["admin", "club_manager"]:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    organizer_input = str(data.get("organizer_id", "")).strip()
    
    try:
        organizer_uuid = uuid.UUID(organizer_input)
        club = db.exec(select(Club).where(Club.id == organizer_uuid)).first()
    except (ValueError, TypeError):
        club = db.exec(
            select(Club).where(
                (Club.federation_code == organizer_input) | (Club.name == organizer_input)
            )
        ).first()

    if not club:
        raise HTTPException(
            status_code=400, 
            detail=f"Nessun club valido trovato per '{organizer_input}'. Seleziona un club registrato."
        )

    data["organizer_id"] = club.id

    for coord in ["latitude", "longitude"]:
        if coord in data and isinstance(data[coord], str) and data[coord].strip():
            try:
                data[coord] = float(data[coord].replace(",", "."))
            except ValueError:
                data[coord] = None

    new_regatta = Regatta(**data)
    db.add(new_regatta)
    db.commit()
    db.refresh(new_regatta)
    return {"id": str(new_regatta.id), "name": new_regatta.name}

@app.get("/regattas/{regatta_id}")
def get_regatta(regatta_id: uuid.UUID, db: Session = Depends(get_db)):
    regatta = db.exec(select(Regatta).where(Regatta.id == regatta_id)).first()
    if not regatta:
        raise HTTPException(status_code=404, detail="Regatta not found")
    return {"regatta": regatta}

@app.put("/regattas/{regatta_id}")
def update_regatta(regatta_id: uuid.UUID, data: dict, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role not in ["admin", "club_manager"]:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    regatta = db.exec(select(Regatta).where(Regatta.id == regatta_id)).first()
    if not regatta:
        raise HTTPException(status_code=404, detail="Regatta not found")
    
    for key, value in data.items():
        setattr(regatta, key, value)
    
    db.commit()
    db.refresh(regatta)
    return {"id": str(regatta.id), "name": regatta.name}

@app.delete("/regattas/{regatta_id}")
def delete_regatta(regatta_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Elimina la regata e rimuove a cascata tutti i record correlati per evitare vincoli di Foreign Key."""
    if current_user.role not in ["admin", "club_manager"]:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    regatta = db.exec(select(Regatta).where(Regatta.id == regatta_id)).first()
    if not regatta:
        raise HTTPException(status_code=404, detail="Regatta not found")
    
    # 1. Recupera ID delle iscrizioni e delle prove collegate
    registrations = db.exec(select(Registration).where(Registration.regatta_id == regatta_id)).all()
    reg_ids = [r.id for r in registrations]
    
    races = db.exec(select(Race).where(Race.regatta_id == regatta_id)).all()
    race_ids = [rc.id for rc in races]
    
    # 2. Rimuove record dipendenti dalle registrazioni
    if reg_ids:
        for tp in db.exec(select(TelemetryPoint).where(TelemetryPoint.registration_id.in_(reg_ids))).all():
            db.delete(tp)
        for ocs in db.exec(select(OCSViolation).where(OCSViolation.registration_id.in_(reg_ids))).all():
            db.delete(ocs)
        for rr in db.exec(select(RaceResult).where(RaceResult.registration_id.in_(reg_ids))).all():
            db.delete(rr)
        for crew in db.exec(select(CrewMember).where(CrewMember.registration_id.in_(reg_ids))).all():
            db.delete(crew)
        for pt in db.exec(select(PaymentTransaction).where(PaymentTransaction.registration_id.in_(reg_ids))).all():
            db.delete(pt)

    # 3. Rimuove record dipendenti dalle prove
    if race_ids:
        for sl in db.exec(select(StartLine).where(StartLine.race_id.in_(race_ids))).all():
            db.delete(sl)
        for tp in db.exec(select(TelemetryPoint).where(TelemetryPoint.race_id.in_(race_ids))).all():
            db.delete(tp)
        for ocs in db.exec(select(OCSViolation).where(OCSViolation.race_id.in_(race_ids))).all():
            db.delete(ocs)
        for rr in db.exec(select(RaceResult).where(RaceResult.race_id.in_(race_ids))).all():
            db.delete(rr)
        for rc in races:
            db.delete(rc)

    # 4. Rimuove boe, classifiche, comunicati e proteste
    for m in db.exec(select(Mark).where(Mark.regatta_id == regatta_id)).all():
        db.delete(m)
    for st in db.exec(select(RegattaStandings).where(RegattaStandings.regatta_id == regatta_id)).all():
        db.delete(st)
    for nb in db.exec(select(NoticeBoardNotice).where(NoticeBoardNotice.regatta_id == regatta_id)).all():
        db.delete(nb)
    for p in db.exec(select(Protest).where(Protest.regatta_id == regatta_id)).all():
        db.delete(p)

    # 5. Rimuove le registrazioni
    for r in registrations:
        db.delete(r)

    # 6. Rimuove la regata
    db.delete(regatta)
    db.commit()

    return {"status": "deleted", "id": str(regatta_id)}

@app.get("/registrations/user/{user_id}")
def get_user_registrations(user_id: uuid.UUID, db: Session = Depends(get_db)):
    statement = select(Registration).where(Registration.user_id == user_id)
    registrations = db.exec(statement).all()
    return {"registrations": registrations}

@app.get("/registrations/{registration_id}/status")
def get_registration_status(registration_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    registration = db.exec(select(Registration).where(Registration.id == registration_id)).first()
    if not registration:
        raise HTTPException(status_code=404, detail="Registration not found")
    
    import hashlib
    expected_hash = hashlib.sha256((registration.signature_certificate or "").encode()).hexdigest()
    
    return {
        "id": str(registration.id),
        "status": registration.status,
        "payment_status": registration.payment_status,
        "signature_valid": registration.signature_hash == expected_hash,
        "created_at": str(registration.created_at) if registration.created_at else None,
        "updated_at": str(registration.updated_at) if registration.updated_at else None,
    }

# ============================================================================
# RATING CERTIFICATES
# ============================================================================

@app.get("/ratings/orc")
def lookup_orc_rating(sail_number: str, db: Session = Depends(get_db)):
    if not sail_number or len(sail_number) < 3:
        raise HTTPException(status_code=400, detail="Invalid sail number")
    
    seed = sum(ord(c) for c in sail_number.upper())
    mock_ratings = {
        "orc": round(0.8 + (seed % 150) / 100, 3),
        "irc": round(0.75 + (seed % 200) / 100, 3),
        "phrf": round(15 + (seed % 40), 1),
    }
    
    return {
        "sail_number": sail_number.upper(),
        **mock_ratings,
        "certificate_url": f"https://certificates.orc.org/{sail_number.upper()}.pdf",
        "issued_date": "2025-06-15",
    }

@app.post("/ratings/orc/calculate")
def calculate_orc_rating(data: RatingLookupRequest, db: Session = Depends(get_db)):
    return {
        "sail_number": data.sail_number,
        "orc_rating": 0.95,
        "message": "ORC rating calculated successfully",
    }

@app.post("/certificates/upload")
def upload_certificate(
    file: Optional[UploadFile] = None,
    cert_type: str = "orc",
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if not file:
        raise HTTPException(status_code=400, detail="No file provided")
    
    allowed_extensions = {'.pdf', '.xml', '.json'}
    ext = os.path.splitext(file.filename)[1].lower() if hasattr(file, 'filename') and file.filename else ''
    
    if ext not in allowed_extensions:
        raise HTTPException(
            status_code=400, 
            detail=f"Invalid file type. Allowed: {', '.join(allowed_extensions)}"
        )
    
    mock_url = f"https://certificates.regatevelichev3.com/{current_user.id}/{datetime.datetime.now().strftime('%Y%m%d%H%M%S')}{ext}"
    
    return {
        "url": mock_url,
        "filename": file.filename if hasattr(file, 'filename') else "certificate.pdf",
        "file_size": 1024 * 50,
        "content_type": "application/pdf" if ext == ".pdf" else f"text/{ext.lstrip('.')}",
    }

@app.get("/certificates/verify")
def verify_certificate(sail_number: str):
    return {
        "sail_number": sail_number,
        "is_valid": True,
        "verified_at": datetime.datetime.now().isoformat(),
        "issuer": "ORC International",
    }

# ============================================================================
# RACE MANAGEMENT & TACTICAL TIMING
# ============================================================================

@app.get("/regattas/{regatta_id}/races")
def get_regatta_races(regatta_id: uuid.UUID, db: Session = Depends(get_db)):
    statement = select(Race).where(Race.regatta_id == regatta_id)
    races = db.exec(statement).all()
    return {"races": races}

@app.get("/tactical/time-to-burn")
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
    start_line = db.exec(select(StartLine).where(StartLine.id == reg.regatta_id.id)).first()

    if not reg or not race or not start_line:
        raise HTTPException(status_code=404, detail="Required data not found")

    engine = TacticalTimingEngine(
        start_line=TimingStartLine(
            committee_boat_lat=start_line.committee_boat_lat,
            committee_boat_lon=start_line.committee_boat_lon,
            pin_boat_lat=start_line.pin_boat_lat,
            pin_boat_lon=start_line.pin_boat_lon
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

@app.get("/tactical/ocs-status")
def get_ocs_status(
    registration_id: uuid.UUID,
    current_lat: float,
    current_lon: float,
    race_id: uuid.UUID,
    db: Session = Depends(get_db)
):
    reg = db.exec(select(Registration).where(Registration.id == registration_id)).first()
    start_line = db.exec(select(StartLine).where(StartLine.id == reg.regatta_id.id)).first()

    if not reg or not start_line:
        raise HTTPException(status_code=404, detail="Data not found")

    result = check_ocs_violation(
        current_lat, current_lon,
        start_line.committee_boat_lat, start_line.committee_boat_lon,
        start_line.pin_boat_lat, start_line.pin_boat_lon
    )
    return result

# ============================================================================
# SCORING MODULE
# ============================================================================

@app.post("/scoring/calculate-results")
async def calculate_race_results(request: ScoringRequest, db: Session = Depends(get_db)):
    service = ScoringService(db)
    try:
        results = await service.calculate_race_results(request.race_id, request.regatta_code)
        return {"status": "success", "results": results}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/standings/{regatta_id}")
def get_regatta_standings(regatta_id: uuid.UUID, db: Session = Depends(get_db)):
    statement = select(RegattaStandings).where(RegattaStandings.regatta_id == regatta_id)
    standings = db.exec(statement).all()
    return standings

# ============================================================================
# CLUB ENDPOINTS
# ============================================================================

@app.get("/clubs")
def list_clubs(db: Session = Depends(get_db)):
    statement = select(Club).order_by(Club.name)
    clubs = db.exec(statement).all()
    return {"clubs": clubs}

@app.post("/clubs", status_code=201)
def create_club(data: dict, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    new_club = Club(**data)
    db.add(new_club)
    db.commit()
    db.refresh(new_club)
    return {"id": str(new_club.id), "name": new_club.name}

@app.get("/clubs/{club_id}")
def get_club(club_id: uuid.UUID, db: Session = Depends(get_db)):
    club = db.exec(select(Club).where(Club.id == club_id)).first()
    if not club:
        raise HTTPException(status_code=404, detail="Club not found")
    return {"club": club}

@app.put("/clubs/{club_id}")
def update_club(club_id: uuid.UUID, data: dict, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    club = db.exec(select(Club).where(Club.id == club_id)).first()
    if not club:
        raise HTTPException(status_code=404, detail="Club not found")
    
    for key, value in data.items():
        setattr(club, key, value)
    
    db.commit()
    db.refresh(club)
    return {"id": str(club.id), "name": club.name}

@app.delete("/clubs/{club_id}")
def delete_club(club_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    club = db.exec(select(Club).where(Club.id == club_id)).first()
    if not club:
        raise HTTPException(status_code=404, detail="Club not found")
    
    db.delete(club)
    db.commit()
    return {"status": "deleted"}

@app.get("/clubs/{club_id}/members")
def get_club_members(club_id: uuid.UUID, db: Session = Depends(get_db)):
    statement = select(ClubMembership).where(ClubMembership.club_id == club_id)
    memberships = db.exec(statement).all()
    return {"memberships": memberships}

@app.post("/clubs/{club_id}/members", status_code=201)
def add_club_member(club_id: uuid.UUID, data: dict, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    membership = ClubMembership(club_id=club_id, user_id=data["user_id"], role=data.get("role", "member"))
    db.add(membership)
    db.commit()
    db.refresh(membership)
    return {"id": str(membership.id), "user_id": str(membership.user_id)}

@app.delete("/clubs/{club_id}/members/{membership_id}")
def remove_club_member(club_id: uuid.UUID, membership_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    membership = db.exec(select(ClubMembership).where(ClubMembership.id == membership_id)).first()
    if not membership or str(membership.club_id) != str(club_id):
        raise HTTPException(status_code=404, detail="Membership not found")
    
    db.delete(membership)
    db.commit()
    return {"status": "deleted"}

# ============================================================================
# NOTICES & NOTIFICATIONS
# ============================================================================

@app.get("/notices")
def get_notices(db: Session = Depends(get_db)):
    statement = select(NoticeBoardNotice).order_by(NoticeBoardNotice.published_at.desc())
    return db.exec(statement).all()

@app.post("/notices/{notice_id}/mark-read")
def mark_notice_read(notice_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"status": "success"}

@app.get("/notification-preferences")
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

@app.put("/notification-preferences")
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

@app.post("/notices")
def create_notice(data: dict, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role not in ["club_manager", "admin"]:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    new_notice = NoticeBoardNotice(**data)
    db.add(new_notice)
    db.commit()
    return new_notice

@app.post("/notices/{notice_id}/publish")
def publish_notice(notice_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pass

@app.post("/notices/{notice_id}/notify-whatsapp")
def notify_whatsapp(notice_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role not in ["club_manager", "admin"]:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    return {"status": "success", "message": "WhatsApp notification sent"}

@app.post("/notices/{notice_id}/notify-sms")
def notify_sms(notice_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role not in ["club_manager", "admin"]:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    return {"status": "success", "message": "SMS notification sent"}

# ============================================================================
# MARK/BUOY MANAGEMENT ENDPOINTS
# ============================================================================

@app.get("/regattas/{regatta_id}/marks")
def get_regatta_marks(
    regatta_id: uuid.UUID,
    race_id: Optional[uuid.UUID] = None,
    db: Session = Depends(get_db)
):
    statement = select(Mark).where(Mark.regatta_id == regatta_id)
    if race_id:
        statement = statement.where(Mark.race_id == race_id)
    marks = db.exec(statement).all()
    return {"marks": marks}

@app.post("/regattas/{regatta_id}/marks", status_code=201)
def create_mark(
    regatta_id: uuid.UUID,
    mark_data: MarkCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role not in ["admin", "club_manager", "race_official"]:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    regatta = db.exec(select(Regatta).where(Regatta.id == regatta_id)).first()
    if not regatta:
        raise HTTPException(status_code=404, detail="Regatta not found")
    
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
    
    return {
        "id": str(new_mark.id),
        "regatta_id": str(regatta_id),
        "race_id": str(new_mark.race_id) if new_mark.race_id else None,
        "mark_letter": new_mark.mark_letter,
        "mark_type": new_mark.mark_type,
        "latitude": new_mark.latitude,
        "longitude": new_mark.longitude,
        "is_robotic": new_mark.is_robotic,
    }

@app.put("/marks/{mark_id}")
def update_mark(
    mark_id: uuid.UUID,
    mark_data: MarkUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role not in ["admin", "club_manager", "race_official"]:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    mark = db.exec(select(Mark).where(Mark.id == mark_id)).first()
    if not mark:
        raise HTTPException(status_code=404, detail="Mark not found")
    
    for field in ["mark_letter", "mark_type", "latitude", "longitude", "is_robotic", "device_id"]:
        value = getattr(mark_data, field, None)
        if value is not None:
            setattr(mark, field, value)
    
    db.commit()
    db.refresh(mark)
    
    return {
        "id": str(mark.id),
        "mark_letter": mark.mark_letter,
        "mark_type": mark.mark_type,
        "latitude": mark.latitude,
        "longitude": mark.longitude,
    }

@app.delete("/marks/{mark_id}")
def delete_mark(
    mark_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role not in ["admin", "club_manager", "race_official"]:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    mark = db.exec(select(Mark).where(Mark.id == mark_id)).first()
    if not mark:
        raise HTTPException(status_code=404, detail="Mark not found")
    
    db.delete(mark)
    db.commit()
    return {"status": "deleted"}

@app.put("/marks/{mark_id}/robotic-position")
def update_robotic_buoy_position(
    mark_id: uuid.UUID,
    position_data: dict,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role not in ["admin", "club_manager"]:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    mark = db.exec(select(Mark).where(Mark.id == mark_id)).first()
    if not mark:
        raise HTTPException(status_code=404, detail="Mark not found")
    
    if not mark.is_robotic:
        raise HTTPException(status_code=400, detail="Mark is not a robotic buoy")
    
    mark.current_latitude = position_data.get("latitude", mark.current_latitude)
    mark.current_longitude = position_data.get("longitude", mark.current_longitude)
    mark.battery_level = position_data.get("battery_level", mark.battery_level)
    mark.last_heartbeat = datetime.datetime.utcnow()
    
    db.commit()
    db.refresh(mark)
    
    return {
        "id": str(mark.id),
        "current_latitude": mark.current_latitude,
        "current_longitude": mark.current_longitude,
        "battery_level": mark.battery_level,
        "last_heartbeat": str(mark.last_heartbeat) if mark.last_heartbeat else None,
    }

# ============================================================================
# SIMULATION & DYNAMIC FLEET / COURSE ENDPOINTS
# ============================================================================

@app.get("/api/simulation/regattas")
def get_simulation_regattas(db: Session = Depends(get_db)):
    """Restituisce l'elenco delle regate per popolare il selettore nella Mappa e nella Dashboard."""
    regattas = db.exec(select(Regatta).order_by(Regatta.start_date.desc())).all()
    return [
        {
            "id": str(r.id),
            "name": r.name,
            "code": r.code,
            "status": r.status,
            "scoring_class": r.scoring_class,
            "latitude": r.latitude,
            "longitude": r.longitude,
        }
        for r in regattas
    ]

@app.get("/api/simulation/regatta/{regatta_id}/course")
def get_simulation_course(regatta_id: uuid.UUID, db: Session = Depends(get_db)):
    """Restituisce il centro mappa, le boe (Mark) e la StartLine per la regata scelta."""
    regatta = db.exec(select(Regatta).where(Regatta.id == regatta_id)).first()
    if not regatta:
        raise HTTPException(status_code=404, detail="Regatta not found")

    marks = db.exec(select(Mark).where(Mark.regatta_id == regatta_id)).all()
    
    center_lat = regatta.latitude or 41.1350
    center_lon = regatta.longitude or 9.5680
    
    course_marks = []
    if marks:
        course_marks = [
            {
                "id": str(m.id),
                "letter": m.mark_letter,
                "type": m.mark_type,
                "latitude": m.latitude,
                "longitude": m.longitude
            }
            for m in marks
        ]
    else:
        # Fallback automatico: se non ci sono boe create, posiziona un triangolo olimpico coerente
        course_marks = [
            {"id": "w1", "letter": "W", "type": "windward", "latitude": center_lat + 0.0100, "longitude": center_lon},
            {"id": "l1", "letter": "L", "type": "leeward", "latitude": center_lat, "longitude": center_lon + 0.0100},
            {"id": "f1", "letter": "F", "type": "finish", "latitude": center_lat, "longitude": center_lon}
        ]

    # Cerca la StartLine (se presente associata a una Race della regata)
    race = db.exec(select(Race).where(Race.regatta_id == regatta_id)).first()
    start_line_data = {
        "committeeBoatLat": center_lat + 0.002,
        "committeeBoatLon": center_lon - 0.002,
        "pinBoatLat": center_lat - 0.002,
        "pinBoatLon": center_lon + 0.002,
    }
    if race:
        sl = db.exec(select(StartLine).where(StartLine.race_id == race.id)).first()
        if sl:
            start_line_data = {
                "committeeBoatLat": sl.p1_latitude,
                "committeeBoatLon": sl.p1_longitude,
                "pinBoatLat": sl.p2_latitude,
                "pinBoatLon": sl.p2_longitude,
            }

    return {
        "centerLat": center_lat,
        "centerLon": center_lon,
        "zoom": 14,
        "courseMarks": course_marks,
        "startLine": start_line_data
    }

@app.get("/api/simulation/regatta/{regatta_id}/fleet")
def get_simulation_fleet(regatta_id: uuid.UUID, db: Session = Depends(get_db)):
    """Restituisce la flotta registrata a questa regata pronta per la simulazione."""
    regatta = db.exec(select(Regatta).where(Regatta.id == regatta_id)).first()
    if not regatta:
        raise HTTPException(status_code=404, detail="Regatta not found")

    registrations = db.exec(
        select(Registration).where(
            Registration.regatta_id == regatta_id,
            Registration.status == "confirmed"
        )
    ).all()

    base_lat = regatta.latitude or 41.1350
    base_lon = regatta.longitude or 9.5680

    fleet = []
    for index, reg in enumerate(registrations):
        # Cerca l'ultimo punto telemetrico salvato
        telem = db.exec(
            select(TelemetryPoint)
            .where(TelemetryPoint.registration_id == reg.id)
            .order_by(TelemetryPoint.timestamp.desc())
        ).first()

        lat = telem.latitude if telem else base_lat + (index * 0.002)
        lon = telem.longitude if telem else base_lon + (index * 0.002)
        heading = telem.heading if (telem and telem.heading is not None) else 180.0 + (index * 15)
        sog = telem.speed_over_ground if telem else 6.5
        cog = telem.course_over_ground if telem else 175.0

        # Recupera il nome del club dell'armatore se registrato
        club_membership = db.exec(
            select(ClubMembership).where(ClubMembership.user_id == reg.user_id)
        ).first()
        club_name = "Circolo Velico"
        if club_membership:
            club = db.exec(select(Club).where(Club.id == club_membership.club_id)).first()
            if club:
                club_name = club.name

        fleet.append({
            "id": f"b-{reg.id}",
            "registrationId": str(reg.id),
            "boatName": reg.boat_name,
            "sailNumber": reg.sail_number,
            "boatClass": reg.boat_class,
            "skipperName": reg.skipper_name,
            "clubName": club_name,
            "latitude": lat,
            "longitude": lon,
            "heading": heading,
            "sog": sog,
            "cog": cog
        })

    return fleet

# ============================================================================
# DASHBOARD API ROUTES
# ============================================================================

from backend.api.dashboard_api import register_dashboard_routes

register_dashboard_routes(app)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)