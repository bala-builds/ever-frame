from typing import Dict, List, Optional

import boto3
import requests
from botocore.config import Config

from config import settings
from face_provider import provider

_s3 = None


def get_r2():
    global _s3
    if _s3 is None:
        _s3 = boto3.client(
            "s3",
            endpoint_url=settings.r2_endpoint,
            aws_access_key_id=settings.r2_access_key_id,
            aws_secret_access_key=settings.r2_secret_access_key,
            region_name="auto",
            config=Config(signature_version="s3v4", connect_timeout=10, read_timeout=20, retries={"max_attempts": 2}),
        )
    return _s3


def _sb_headers(extra: Optional[Dict[str, str]] = None) -> Dict[str, str]:
    h = {
        "apikey": settings.supabase_secret_key,
        "Authorization": f"Bearer {settings.supabase_secret_key}",
        "Content-Type": "application/json",
    }
    if extra:
        h.update(extra)
    return h


def _vec_literal(vec: List[float]) -> str:
    return "[" + ",".join(f"{v:.6f}" for v in vec) + "]"


def index_pending_jobs(event_id: Optional[str] = None, limit: int = 20) -> Dict[str, int]:
    params = {
        "select": "id,event_id,photo_id,attempts,payload",
        "job_type": "eq.face_index",
        "state": "eq.queued",
        "order": "created_at.asc",
        "limit": str(limit),
    }
    if event_id:
        params["event_id"] = f"eq.{event_id}"

    resp = requests.get(
        f"{settings.supabase_url}/rest/v1/ingest_jobs",
        headers=_sb_headers(),
        params=params,
        timeout=20,
    )
    resp.raise_for_status()
    jobs = resp.json()

    stats = {"processed": 0, "indexed_faces": 0, "failed": 0}
    r2 = get_r2()

    for job in jobs:
        job_id = job["id"]
        ev_id = job["event_id"]
        photo_id = job.get("photo_id")
        attempts = int(job.get("attempts") or 0) + 1

        if not photo_id:
            requests.patch(
                f"{settings.supabase_url}/rest/v1/ingest_jobs",
                headers=_sb_headers(),
                params={"id": f"eq.{job_id}"},
                json={"state": "failed", "attempts": attempts, "sanitized_error": "Missing photo_id"},
                timeout=15,
            )
            stats["failed"] += 1
            continue

        # Atomically claim job so multiple autoscaled containers never double-index the same photo
        claim = requests.patch(
            f"{settings.supabase_url}/rest/v1/ingest_jobs",
            headers=_sb_headers({"Prefer": "return=representation"}),
            params={"id": f"eq.{job_id}", "state": "eq.queued"},
            json={"state": "running", "attempts": attempts},
            timeout=15,
        )
        if not claim.ok or not claim.json():
            continue
        requests.patch(
            f"{settings.supabase_url}/rest/v1/photos",
            headers=_sb_headers(),
            params={"id": f"eq.{photo_id}"},
            json={"status": "indexing"},
            timeout=15,
        )

        try:
            # Fetch authoritative photo record (skip removed photos)
            p_res = requests.get(
                f"{settings.supabase_url}/rest/v1/photos",
                headers=_sb_headers(),
                params={"id": f"eq.{photo_id}", "select": "id,event_id,original_key,thumb_1280_key,status"},
                timeout=15,
            )
            p_res.raise_for_status()
            rows = p_res.json()
            if not rows or rows[0]["status"] == "removed":
                requests.patch(
                    f"{settings.supabase_url}/rest/v1/ingest_jobs",
                    headers=_sb_headers(),
                    params={"id": f"eq.{job_id}"},
                    json={"state": "completed", "sanitized_error": "Photo removed before indexing"},
                    timeout=15,
                )
                continue

            photo = rows[0]
            # Prefer 1280px WebP derivative when available for fast CPU inference
            obj_key = photo.get("thumb_1280_key") or photo["original_key"]
            obj = r2.get_object(Bucket=settings.r2_bucket, Key=obj_key)
            img_bytes = obj["Body"].read()

            faces = provider.extract_faces(img_bytes)

            # Replace any prior embeddings for this photo atomically
            requests.delete(
                f"{settings.supabase_url}/rest/v1/face_embeddings",
                headers=_sb_headers(),
                params={"photo_id": f"eq.{photo_id}"},
                timeout=15,
            )

            if faces:
                payload = [
                    {
                        "photo_id": photo_id,
                        "event_id": ev_id,
                        "embedding": _vec_literal(f.embedding),
                        "model_version": provider.model_version,
                        "quality_score": f.quality_score,
                        "bbox": f.bbox,
                    }
                    for f in faces
                ]
                ins = requests.post(
                    f"{settings.supabase_url}/rest/v1/face_embeddings",
                    headers=_sb_headers({"Prefer": "return=minimal"}),
                    json=payload,
                    timeout=20,
                )
                ins.raise_for_status()

            requests.patch(
                f"{settings.supabase_url}/rest/v1/photos",
                headers=_sb_headers(),
                params={"id": f"eq.{photo_id}"},
                json={"face_count": len(faces), "status": "searchable"},
                timeout=15,
            )
            requests.patch(
                f"{settings.supabase_url}/rest/v1/ingest_jobs",
                headers=_sb_headers(),
                params={"id": f"eq.{job_id}"},
                json={"state": "completed", "sanitized_error": None},
                timeout=15,
            )
            stats["processed"] += 1
            stats["indexed_faces"] += len(faces)
            print(f"[indexer] photo={photo_id} faces={len(faces)} status=searchable", flush=True)
        except Exception as exc:
            err = str(exc)[:220]
            print(f"[indexer] photo={photo_id} error={err}", flush=True)
            requests.patch(
                f"{settings.supabase_url}/rest/v1/photos",
                headers=_sb_headers(),
                params={"id": f"eq.{photo_id}"},
                json={"status": "visible"},  # Keep photo visible even if indexing fails
                timeout=15,
            )
            requests.patch(
                f"{settings.supabase_url}/rest/v1/ingest_jobs",
                headers=_sb_headers(),
                params={"id": f"eq.{job_id}"},
                json={"state": "failed", "sanitized_error": err},
                timeout=15,
            )
            stats["failed"] += 1

    return stats
