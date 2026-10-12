"""
Arrivi con foto - il giudice fotografa l'arrivo col telefono e registra l'ordine.

Flusso tipico:
  1. GET    /api/time                                  (il telefono stima lo scarto del suo orologio)
  2. POST   /api/regattas/{id}/races                   (crea la prova, se non esiste)
  3. DELETE /api/races/{id}                            (elimina la prova e ripulisce foto, file e arrivi)
  4. POST   /api/races/{id}/finish-photos              (carica la foto con l'istante di scatto)
  5. POST   /api/races/{id}/finish-entries             (associa una barca alla foto: l'orario viene dalla foto)
  6. PUT    /api/races/{id}/finish-entries/order       (il giudice corregge l'ordine, se serve)
  7. DELETE /api/finish-photos/{photo_id}              (elimina la foto errata e il file su disco)
  8. DELETE /api/finish-entries/{entry_id}             (annulla l'arrivo e rimette la barca in mare)
  9. GET    /api/races/{id}/finish-sheet               (elenco provvisorio + barche ancora da registrare)
"""
import os
import uuid
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator
from sqlmodel import Session, select

from backend.auth import require_role
from backend.database import get_db
from backend.models import (
    FinishEntry,
    FinishPhoto,
    Race,
    Regatta,
    Registration,
    User,
)
from backend.services import finish_service as fs

router = APIRouter(prefix="/api", tags=["Arrivi"])

# Include 'jury' tra i ruoli con permesso di scrittura sul traguardo
WRITE_ROLES = ["admin", "club_manager", "race_official", "jury"]
READ_ROLES = WRITE_ROLES

FINISH_PHOTO_DIR = "uploads/finish_photos"


# ---------------------------------------------------------------------------
# Schemi
# ---------------------------------------------------------------------------

class RaceCreate(BaseModel):
    scheduled_start: datetime
    race_number: Optional[int] = Field(default=None, ge=1)
    course_type: str = Field(default="windward_leeward", max_length=50)


class FinishEntryCreate(BaseModel):
    registration_id: uuid.UUID
    photo_id: Optional[uuid.UUID] = None
    finish_time: Optional[datetime] = None
    status: str = fs.FINISHED
    note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("status")
    @classmethod
    def _status_valid(cls, value: str) -> str:
        val_clean = value.strip().lower()
        for valid in fs.VALID_STATUSES:
            if val_clean == valid.lower():
                return valid
        raise ValueError(f"Stato non valido. Ammessi: {', '.join(fs.VALID_STATUSES)}")


class FinishEntryUpdate(BaseModel):
    photo_id: Optional[uuid.UUID] = None
    finish_time: Optional[datetime] = None
    status: Optional[str] = None
    note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("status")
    @classmethod
    def _status_valid(cls, value: Optional[str]) -> Optional[str]:
        if value is not None:
            val_clean = value.strip().lower()
            for valid in fs.VALID_STATUSES:
                if val_clean == valid.lower():
                    return valid
            raise ValueError(f"Stato non valido. Ammessi: {', '.join(fs.VALID_STATUSES)}")
        return value


class FinishOrderBody(BaseModel):
    entry_ids: List[uuid.UUID]


# ---------------------------------------------------------------------------
# Utilità
# ---------------------------------------------------------------------------

def _get_race_locked(db: Session, race_id: uuid.UUID) -> Race:
    """Legge la prova bloccandola: evita conflitti concorrenti nell'ordine di arrivo."""
    race = db.exec(select(Race).where(Race.id == race_id).with_for_update()).first()
    if not race:
        raise HTTPException(status_code=404, detail="Prova non trovata")
    return race


def _race_entries(db: Session, race_id: uuid.UUID) -> List[FinishEntry]:
    return list(db.exec(select(FinishEntry).where(FinishEntry.race_id == race_id)).all())


def _entry_dict(entry: FinishEntry, reg: Optional[Registration]) -> dict:
    return {
        "id": str(entry.id),
        "registration_id": str(entry.registration_id),
        "sail_number": reg.sail_number if reg else None,
        "skipper_name": reg.skipper_name if reg else None,
        "boat_class": reg.boat_class if reg else None,
        "status": entry.status,
        "finish_order": entry.finish_order,
        "finish_time": fs.iso_z(entry.finish_time),
        "photo_id": str(entry.photo_id) if entry.photo_id else None,
        "note": entry.note,
    }


# ---------------------------------------------------------------------------
# Orologio del server
# ---------------------------------------------------------------------------

@router.get("/time")
def server_time():
    now = fs.utcnow()
    epoch_ms = int((now - datetime(1970, 1, 1)).total_seconds() * 1000)
    return {"server_time_ms": epoch_ms, "server_time_iso": fs.iso_z(now)}


# ---------------------------------------------------------------------------
# Prove
# ---------------------------------------------------------------------------

@router.post("/regattas/{regatta_id}/races", status_code=201)
def create_race(
    regatta_id: uuid.UUID,
    data: RaceCreate,
    current_user: User = Depends(require_role(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    if not db.exec(select(Regatta).where(Regatta.id == regatta_id)).first():
        raise HTTPException(status_code=404, detail="Regata non trovata")

    existing = db.exec(select(Race.race_number).where(Race.regatta_id == regatta_id)).all()
    number = data.race_number or (max(existing) + 1 if existing else 1)
    if number in existing:
        raise HTTPException(status_code=409, detail=f"La prova {number} esiste già")

    race = Race(
        regatta_id=regatta_id,
        race_number=number,
        scheduled_start=fs.to_naive_utc(data.scheduled_start),
        course_type=data.course_type,
    )
    db.add(race)
    db.commit()
    db.refresh(race)
    return {
        "id": str(race.id),
        "regatta_id": str(race.regatta_id),
        "race_number": race.race_number,
        "scheduled_start": fs.iso_z(race.scheduled_start),
        "course_type": race.course_type,
        "status": race.status,
    }


@router.delete("/races/{race_id}", status_code=204)
def delete_race(
    race_id: uuid.UUID,
    current_user: User = Depends(require_role(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    """Elimina una prova, ripulendo a cascata tutti gli arrivi registrati,
    le foto memorizzate nel DB e i relativi file fisici su disco."""
    race = db.exec(select(Race).where(Race.id == race_id)).first()
    if not race:
        raise HTTPException(status_code=404, detail="Prova non trovata")

    # 1. Rimuove gli arrivi FinishEntry collegati
    entries = db.exec(select(FinishEntry).where(FinishEntry.race_id == race_id)).all()
    for entry in entries:
        db.delete(entry)
    db.flush()

    # 2. Rimuove file fisici dal disco e i record FinishPhoto
    photos = db.exec(select(FinishPhoto).where(FinishPhoto.race_id == race_id)).all()
    for photo in photos:
        file_path = os.path.join(FINISH_PHOTO_DIR, os.path.basename(photo.file_name))
        if os.path.isfile(file_path):
            try:
                os.remove(file_path)
            except OSError:
                pass
        db.delete(photo)
    db.flush()

    # 3. Elimina definitivamente la prova
    db.delete(race)
    db.commit()
    return None


# ---------------------------------------------------------------------------
# Foto
# ---------------------------------------------------------------------------

@router.post("/races/{race_id}/finish-photos", status_code=201)
def upload_finish_photo(
    race_id: uuid.UUID,
    file: UploadFile = File(...),
    captured_at: str = Form(..., description="Istante dello scatto: ISO 8601 o millisecondi dal 1970"),
    clock_offset_ms: Optional[int] = Form(default=None, ge=-86_400_000, le=86_400_000),
    note: Optional[str] = Form(default=None, max_length=500),
    current_user: User = Depends(require_role(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    if not db.exec(select(Race).where(Race.id == race_id)).first():
        raise HTTPException(status_code=404, detail="Prova non trovata")

    try:
        captured = fs.parse_capture_time(captured_at)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    data = file.file.read(fs.MAX_PHOTO_BYTES + 1)
    if not data:
        raise HTTPException(status_code=400, detail="File vuoto")
    if len(data) > fs.MAX_PHOTO_BYTES:
        raise HTTPException(status_code=413, detail="Foto troppo grande (massimo 10 MB)")

    detected = fs.detect_image_type(data)
    if not detected:
        raise HTTPException(status_code=415, detail="Formato non ammesso: usa JPEG, PNG o WebP")
    content_type, extension = detected

    file_name = f"{uuid.uuid4().hex}.{extension}"
    os.makedirs(FINISH_PHOTO_DIR, exist_ok=True)
    with open(os.path.join(FINISH_PHOTO_DIR, file_name), "wb") as out:
        out.write(data)

    photo = FinishPhoto(
        race_id=race_id,
        uploaded_by=current_user.id,
        file_name=file_name,
        content_type=content_type,
        size_bytes=len(data),
        sha256=fs.sha256_hex(data),
        captured_at=captured,
        clock_offset_ms=clock_offset_ms,
        note=note,
    )
    db.add(photo)
    db.commit()
    db.refresh(photo)
    return {
        "id": str(photo.id),
        "captured_at": fs.iso_z(photo.captured_at),
        "sha256": photo.sha256,
        "size_bytes": photo.size_bytes,
        "content_type": photo.content_type,
    }


@router.get("/finish-photos/{photo_id}/image")
def get_finish_photo(
    photo_id: uuid.UUID,
    current_user: User = Depends(require_role(READ_ROLES)),
    db: Session = Depends(get_db),
):
    photo = db.exec(select(FinishPhoto).where(FinishPhoto.id == photo_id)).first()
    if not photo:
        raise HTTPException(status_code=404, detail="Foto non trovata")

    path = os.path.join(FINISH_PHOTO_DIR, os.path.basename(photo.file_name))
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="File della foto non trovato")

    return FileResponse(
        path,
        media_type=photo.content_type,
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, max-age=3600",
        },
    )


@router.delete("/finish-photos/{photo_id}", status_code=204)
def delete_finish_photo(
    photo_id: uuid.UUID,
    current_user: User = Depends(require_role(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    """Elimina una foto del traguardo e il relativo file su disco.
    Gli arrivi associati mantengono il tempo ma perdono il riferimento alla foto."""
    photo = db.exec(select(FinishPhoto).where(FinishPhoto.id == photo_id)).first()
    if not photo:
        raise HTTPException(status_code=404, detail="Foto non trovata")

    linked_entries = db.exec(select(FinishEntry).where(FinishEntry.photo_id == photo_id)).all()
    for entry in linked_entries:
        entry.photo_id = None
        db.add(entry)

    path = os.path.join(FINISH_PHOTO_DIR, os.path.basename(photo.file_name))
    if os.path.isfile(path):
        try:
            os.remove(path)
        except OSError:
            pass

    db.delete(photo)
    db.commit()
    return None


# ---------------------------------------------------------------------------
# Registro arrivi
# ---------------------------------------------------------------------------

@router.post("/races/{race_id}/finish-entries", status_code=201)
def create_finish_entry(
    race_id: uuid.UUID,
    data: FinishEntryCreate,
    current_user: User = Depends(require_role(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    race = _get_race_locked(db, race_id)

    reg = db.exec(select(Registration).where(Registration.id == data.registration_id)).first()
    if not reg or reg.regatta_id != race.regatta_id:
        raise HTTPException(status_code=400, detail="La barca non è iscritta a questa regata")

    entries = _race_entries(db, race_id)
    if any(e.registration_id == data.registration_id for e in entries):
        raise HTTPException(status_code=409, detail="Questa barca ha già un arrivo o stato registrato")

    finish_time = fs.to_naive_utc(data.finish_time) if data.finish_time else None
    if data.photo_id:
        photo = db.exec(select(FinishPhoto).where(FinishPhoto.id == data.photo_id)).first()
        if not photo or photo.race_id != race_id:
            raise HTTPException(status_code=400, detail="Foto non valida per questa prova")
        if finish_time is None and data.status == fs.FINISHED:
            finish_time = photo.captured_at

    # Se lo status non è FINISHED (es. DNF, DNS), azzera tempo e foto
    is_finished = (data.status == fs.FINISHED)

    entry = FinishEntry(
        race_id=race_id,
        registration_id=data.registration_id,
        photo_id=data.photo_id if is_finished else None,
        status=data.status,
        finish_time=finish_time if is_finished else None,
        note=data.note,
        created_by=current_user.id,
    )
    fs.place_new_entry(entries, entry)
    db.add(entry)
    for other in entries:
        db.add(other)
    db.commit()
    db.refresh(entry)
    return _entry_dict(entry, reg)


@router.put("/finish-entries/{entry_id}")
def update_finish_entry(
    entry_id: uuid.UUID,
    data: FinishEntryUpdate,
    current_user: User = Depends(require_role(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    entry = db.exec(select(FinishEntry).where(FinishEntry.id == entry_id)).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Arrivo non trovato")
    _get_race_locked(db, entry.race_id)
    db.refresh(entry)

    changes = data.model_dump(exclude_unset=True)
    position_changed = False

    if "photo_id" in changes:
        if changes["photo_id"] is not None:
            photo = db.exec(select(FinishPhoto).where(FinishPhoto.id == changes["photo_id"])).first()
            if not photo or photo.race_id != entry.race_id:
                raise HTTPException(status_code=400, detail="Foto non valida per questa prova")
        entry.photo_id = changes["photo_id"]

    if "status" in changes and changes["status"] is not None and changes["status"] != entry.status:
        entry.status = changes["status"]
        position_changed = True
    if "finish_time" in changes:
        entry.finish_time = fs.to_naive_utc(changes["finish_time"]) if changes["finish_time"] else None
        position_changed = True
    if "note" in changes:
        entry.note = changes["note"]

    if entry.status != fs.FINISHED:
        entry.finish_time = None
        entry.photo_id = None

    entry.updated_at = fs.utcnow()

    entries = _race_entries(db, entry.race_id)
    others = [e for e in entries if e.id != entry.id]
    if entry.status == fs.FINISHED and position_changed:
        fs.place_new_entry(others, entry)
    else:
        fs.normalize_after_change(entries)

    for item in entries:
        db.add(item)
    db.commit()
    db.refresh(entry)
    reg = db.exec(select(Registration).where(Registration.id == entry.registration_id)).first()
    return _entry_dict(entry, reg)


@router.delete("/finish-entries/{entry_id}", status_code=204)
def delete_finish_entry(
    entry_id: uuid.UUID,
    current_user: User = Depends(require_role(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    """Annulla l'arrivo della barca, rimuovendola dalla classifica e ripristinandola tra i concorrenti."""
    entry = db.exec(select(FinishEntry).where(FinishEntry.id == entry_id)).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Arrivo non trovato")
    race_id = entry.race_id
    _get_race_locked(db, race_id)

    db.delete(entry)
    db.flush()
    remaining = _race_entries(db, race_id)
    fs.normalize_after_change(remaining)
    for item in remaining:
        db.add(item)
    db.commit()
    return None


@router.put("/races/{race_id}/finish-entries/order")
def reorder_finish_entries(
    race_id: uuid.UUID,
    data: FinishOrderBody,
    current_user: User = Depends(require_role(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    _get_race_locked(db, race_id)
    entries = _race_entries(db, race_id)
    try:
        fs.apply_manual_order(entries, data.entry_ids)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    for item in entries:
        db.add(item)
    db.commit()
    return {"updated": len(data.entry_ids)}


@router.get("/races/{race_id}/finish-sheet")
def get_finish_sheet(
    race_id: uuid.UUID,
    current_user: User = Depends(require_role(READ_ROLES)),
    db: Session = Depends(get_db),
):
    race = db.exec(select(Race).where(Race.id == race_id)).first()
    if not race:
        raise HTTPException(status_code=404, detail="Prova non trovata")

    registrations = list(
        db.exec(select(Registration).where(Registration.regatta_id == race.regatta_id)).all()
    )
    by_id = {r.id: r for r in registrations}
    entries = _race_entries(db, race_id)
    photos = list(db.exec(select(FinishPhoto).where(FinishPhoto.race_id == race_id)).all())

    finished = sorted(
        [e for e in entries if e.status == fs.FINISHED],
        key=lambda e: (e.finish_order is None, e.finish_order or 0),
    )
    not_finished = sorted(
        [e for e in entries if e.status != fs.FINISHED],
        key=lambda e: (by_id[e.registration_id].sail_number if e.registration_id in by_id else ""),
    )
    recorded = {e.registration_id for e in entries}

    return {
        "race": {
            "id": str(race.id),
            "race_number": race.race_number,
            "status": race.status,
            "scheduled_start": fs.iso_z(race.scheduled_start),
        },
        "entries": [_entry_dict(e, by_id.get(e.registration_id)) for e in finished + not_finished],
        "photos": [
            {
                "id": str(p.id),
                "captured_at": fs.iso_z(p.captured_at),
                "note": p.note,
                "boats": sum(1 for e in entries if e.photo_id == p.id),
            }
            for p in sorted(photos, key=lambda p: p.captured_at)
        ],
        "pending_registrations": [
            {
                "registration_id": str(r.id),
                "sail_number": r.sail_number,
                "skipper_name": r.skipper_name,
                "boat_class": r.boat_class,
            }
            for r in registrations
            if r.id not in recorded
        ],
    }


def register_finish_routes(app):
    app.include_router(router)