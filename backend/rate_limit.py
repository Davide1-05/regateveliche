"""
Limitatore di tentativi in memoria (finestra scorrevole), per login e recupero password.

Basta un solo processo uvicorn (come nel Dockerfile attuale). Con più worker o più
container servirebbe uno storage condiviso (es. Redis), perché ogni processo
terrebbe il proprio conteggio.
"""
import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict

from fastapi import HTTPException, Request, status


class RateLimiter:
    def __init__(self, max_attempts: int, window_seconds: int):
        self.max_attempts = max_attempts
        self.window = window_seconds
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> Deque[float]:
        hits = self._hits[key]
        while hits and hits[0] <= now - self.window:
            hits.popleft()
        return hits

    def check(self, key: str) -> None:
        """Solleva 429 se la chiave ha esaurito i tentativi nella finestra."""
        now = time.monotonic()
        with self._lock:
            hits = self._prune(key, now)
            if len(hits) >= self.max_attempts:
                retry_after = int(hits[0] + self.window - now) + 1
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"Troppi tentativi. Riprova tra {max(1, retry_after // 60)} minuti.",
                    headers={"Retry-After": str(retry_after)},
                )

    def hit(self, key: str) -> None:
        """Registra un tentativo per la chiave."""
        now = time.monotonic()
        with self._lock:
            self._prune(key, now).append(now)
            # pulizia occasionale delle chiavi vuote per non far crescere la memoria
            if len(self._hits) > 10_000:
                for k in [k for k, v in self._hits.items() if not v]:
                    del self._hits[k]

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)


def client_ip(request: Request) -> str:
    """
    IP del client. Il backend è raggiungibile solo tramite Traefik (nessuna porta
    pubblicata nel compose), che imposta X-Forwarded-For: si usa il primo indirizzo.
    """
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


# Login: 5 tentativi falliti per email+IP e 20 per IP ogni 15 minuti
login_failures_by_account = RateLimiter(max_attempts=5, window_seconds=15 * 60)
login_failures_by_ip = RateLimiter(max_attempts=20, window_seconds=15 * 60)

# Recupero password: 3 richieste per email e 10 per IP ogni 15 minuti
password_reset_by_account = RateLimiter(max_attempts=3, window_seconds=15 * 60)
password_reset_by_ip = RateLimiter(max_attempts=10, window_seconds=15 * 60)
