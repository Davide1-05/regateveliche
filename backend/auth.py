"""Authentication and authorization module with JWT and OAuth2 (RF08)."""

from datetime import datetime, timedelta
from typing import Optional, Any
import jwt
import hashlib
import uuid
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlmodel import Session, select

from backend.config import get_settings
from backend.database import get_db
from backend.models import User, RefreshToken

settings = get_settings()

pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/login")


# ============================================================================
# PASSWORD UTILITIES
# ============================================================================

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a password against its hash using Argon2."""
    return pwd_context.verify(plain_password, hashed_password)


def hash_password(password: str) -> str:
    """Hash a password using Argon2."""
    return pwd_context.hash(password)


# ============================================================================
# JWT TOKEN UTILITIES
# ============================================================================

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Create a short-lived JWT access token."""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(
            minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
        )
    
    # Marcatura esplicita del tipo di token
    to_encode.update({"exp": expire, "type": "access"})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


REFRESH_TOKEN_DAYS = 7


def create_refresh_token(data: dict) -> str:
    """Create a long-lived JWT refresh token (7 days).

    Il jti casuale rende ogni token unico (serve per salvarne l'hash e revocarlo).
    Per i login usare issue_refresh_token, che lo registra anche nel DB.
    """
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(days=REFRESH_TOKEN_DAYS)
    to_encode.update({"exp": expire, "type": "refresh", "jti": uuid.uuid4().hex})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_token(token: str) -> Optional[dict]:
    """Decode and validate signature and expiry of a JWT token."""
    try:
        return jwt.decode(
            token, 
            settings.SECRET_KEY, 
            algorithms=[settings.JWT_ALGORITHM]
        )
    except (jwt.ExpiredSignatureError, jwt.InvalidTokenError):
        return None


decode_access_token = decode_token


def hash_refresh_token(token: str) -> str:
    """Hash a refresh token for secure storage."""
    return hashlib.sha256(token.encode('utf-8')).hexdigest()


# ============================================================================
# REFRESH TOKEN: salvataggio, rotazione e revoca
# Nel DB si salva solo l'hash: un token è valido solo finché la sua riga esiste.
# ============================================================================

def issue_refresh_token(db: Session, user_id: uuid.UUID) -> str:
    """Crea un refresh token e ne registra l'hash (senza commit)."""
    token = create_refresh_token({"sub": str(user_id)})
    db.add(RefreshToken(
        user_id=user_id,
        token_hash=hash_refresh_token(token),
        expires_at=datetime.utcnow() + timedelta(days=REFRESH_TOKEN_DAYS),
    ))
    return token


def consume_refresh_token(db: Session, token: str) -> Optional[uuid.UUID]:
    """
    Valida un refresh token e lo elimina (rotazione: ogni token si usa una volta).
    Restituisce l'id utente, oppure None se il token è scaduto, revocato o già usato.
    """
    payload = decode_token(token)
    if not payload or payload.get("type") != "refresh" or "sub" not in payload:
        return None
    row = db.exec(
        select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(token))
    ).first()
    if row is None:
        return None
    db.delete(row)
    if row.expires_at < datetime.utcnow():
        return None
    try:
        user_id = uuid.UUID(str(payload["sub"]))
    except (ValueError, TypeError):
        return None
    return user_id if user_id == row.user_id else None


def revoke_refresh_token(db: Session, token: str) -> None:
    """Revoca un singolo refresh token (logout da questo dispositivo)."""
    row = db.exec(
        select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(token))
    ).first()
    if row is not None:
        db.delete(row)


def revoke_all_refresh_tokens(db: Session, user_id: uuid.UUID) -> None:
    """Revoca tutte le sessioni dell'utente (es. dopo il cambio password)."""
    for row in db.exec(select(RefreshToken).where(RefreshToken.user_id == user_id)).all():
        db.delete(row)


def purge_expired_refresh_tokens(db: Session) -> None:
    """Elimina i token scaduti, così la tabella non cresce all'infinito."""
    for row in db.exec(select(RefreshToken).where(RefreshToken.expires_at < datetime.utcnow())).all():
        db.delete(row)


# ============================================================================
# PASSWORD RESET UTILITIES
# ============================================================================

def _password_fingerprint(hashed_password: str) -> str:
    """Impronta dell'hash della password attuale: cambia appena la password cambia."""
    return hashlib.sha256(hashed_password.encode("utf-8")).hexdigest()[:16]


def create_password_reset_token(user: User) -> str:
    """
    Genera un token JWT dedicato al reset password (valido 20 minuti).
    Contiene l'impronta della password attuale: dopo il primo utilizzo la password
    cambia e il token non è più valido (monouso, senza tabelle aggiuntive).
    """
    expire = datetime.utcnow() + timedelta(minutes=20)
    to_encode = {
        "sub": user.email,
        "type": "password_reset",
        "pwd": _password_fingerprint(user.hashed_password),
        "exp": expire
    }
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def verify_password_reset_token(token: str, db: Session) -> Optional[User]:
    """Valida il token di reset e restituisce l'utente se valido, non scaduto e non già usato."""
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM]
        )
    except (jwt.ExpiredSignatureError, jwt.InvalidTokenError):
        return None
    if payload.get("type") != "password_reset" or not payload.get("sub"):
        return None
    user = db.exec(select(User).where(User.email == payload["sub"])).first()
    if not user or payload.get("pwd") != _password_fingerprint(user.hashed_password):
        return None
    return user


# ============================================================================
# USER VERIFICATION & RBAC
# ============================================================================

async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
) -> User:
    """Retrieve current user. Enforces 'type == access' to prevent refresh token abuse."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Credenziali non valide o sessione scaduta",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    payload = decode_token(token)
    if payload is None:
        raise credentials_exception
    
    # Protezione anti-abuso: respinge refresh token usati come access token
    if payload.get("type") != "access":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Tipo di token non valido: richiesto Access Token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    user_id: str = payload.get("sub")
    if user_id is None:
        raise credentials_exception
    
    user = db.exec(select(User).where(User.id == user_id)).first()
    if user is None or not getattr(user, "is_active", True):
        raise credentials_exception
        
    return user


async def get_current_active_user(
    current_user: User = Depends(get_current_user)
) -> User:
    if not getattr(current_user, "is_active", True):
        raise HTTPException(status_code=400, detail="Utente non attivo")
    return current_user


def require_role(allowed_roles):
    if isinstance(allowed_roles, str):
        allowed_roles = [allowed_roles]
    elif isinstance(allowed_roles, list):
        flat_roles = []
        for r in allowed_roles:
            if isinstance(r, list):
                flat_roles.extend(r)
            else:
                flat_roles.append(r)
        allowed_roles = [str(r) for r in flat_roles]

    def role_checker(current_user: User = Depends(get_current_user)):
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Accesso negato. Ruoli autorizzati: {', '.join(allowed_roles)}"
            )
        return current_user
    return role_checker


require_admin = require_role("admin")
require_club_manager = require_role(["club_manager", "admin"])
require_race_official = require_role(["race_official", "admin"])
require_authenticated = require_role(["sailor", "club_manager", "race_official", "admin"])


# ============================================================================
# AUTHENTICATION ENDPOINT HELPERS
# ============================================================================

async def authenticate_user(email: str, password: str, db: Session = Depends(get_db)) -> Optional[dict]:
    """Authenticate a user with email and password."""
    user = db.exec(select(User).where(User.email == email)).first()
    
    if not user:
        return None
    
    if not verify_password(password, user.hashed_password):
        return None
    
    if not user.is_active:
        return None
    
    return {
        "id": str(user.id),
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "is_verified": user.is_verified
    }