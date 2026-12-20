import asyncio
import hmac
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, UploadFile

from config import settings
from face_provider import FaceQueryError, provider
from indexer import index_pending_jobs

MAX_SELFIE_BYTES = 12 * 1024 * 1024


def require_worker_secret(authorization: Optional[str] = Header(default=None)) -> None:
    if not settings.worker_secret:
        raise HTTPException(status_code=503, detail="FACE_WORKER_SECRET not configured")
    expected = f"Bearer {settings.worker_secret}"
    if not authorization or not hmac.compare_digest(authorization, expected):
        raise HTTPException(status_code=401, detail="Unauthorized")


async def _autopoll_loop() -> None:
    await asyncio.sleep(3)
    while True:
        try:
            await asyncio.to_thread(index_pending_jobs, None, 10)
        except Exception:
            pass
        await asyncio.sleep(max(5, settings.autopoll_interval_sec))


@asynccontextmanager
async def lifespan(_app: FastAPI):
    provider.load()
    task = asyncio.create_task(_autopoll_loop()) if settings.autopoll_enabled else None
    try:
        yield
    finally:
        if task:
            task.cancel()


app = FastAPI(title="Everframe Face Worker", version="0.1.0", lifespan=lifespan)


@app.get("/health")
def health():
    return {
        "ok": True,
        "model_version": provider.model_version,
        "device": str(provider.device),
        "threshold": settings.match_threshold,
        "autopoll": settings.autopoll_enabled,
    }


@app.post("/embed-selfie", dependencies=[Depends(require_worker_secret)])
async def embed_selfie(selfie: UploadFile = File(...)):
    raw = await selfie.read()
    if not raw or len(raw) > MAX_SELFIE_BYTES:
        raise HTTPException(status_code=400, detail="Invalid or oversized selfie image (max 12 MB)")
    try:
        face = await asyncio.to_thread(provider.extract_single_query_face, raw)
    except FaceQueryError as exc:
        raise HTTPException(status_code=422, detail={"code": exc.code, "message": str(exc)})
    except Exception:
        raise HTTPException(status_code=400, detail={"code": "decode_error", "message": "Could not decode selfie image."})
    finally:
        # Clear reference immediately — raw selfie is never stored or logged
        del raw

    return {
        "embedding": face.embedding,
        "quality_score": face.quality_score,
        "model_version": provider.model_version,
    }


@app.post("/index/run", dependencies=[Depends(require_worker_secret)])
async def run_indexer(event_id: Optional[str] = Query(default=None), limit: int = Query(default=20, ge=1, le=50)):
    stats = await asyncio.to_thread(index_pending_jobs, event_id, limit)
    return {"ok": True, "stats": stats}
