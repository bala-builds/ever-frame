"""Modal serverless autoscaling deployment for Everframe face-worker.

Handles 100+ concurrent guest selfie searches with zero client downloads
and scales back to $0 when no event is active.

Deploy steps:
  1. pip install modal && modal setup
  2. modal secret create everframe-face-secrets \
       SUPABASE_URL=... \
       SUPABASE_SECRET_KEY=... \
       R2_ENDPOINT=... \
       R2_BUCKET=everframe \
       R2_ACCESS_KEY_ID=... \
       R2_SECRET_ACCESS_KEY=... \
       FACE_WORKER_SECRET=...
  3. modal deploy face-worker/modal_app.py
  4. Copy the printed HTTPS URL into Vercel `everframe-photostudio` -> FACE_WORKER_URL
"""

import modal

app = modal.App("everframe-face-worker")

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libglib2.0-0", "libgl1")
    .pip_install(
        "fastapi>=0.115.0",
        "uvicorn[standard]>=0.32.0",
        "python-multipart>=0.0.12",
        "pillow>=10.0.0,<11.0.0",
        "numpy>=1.26.0,<2.0.0",
        "boto3>=1.35.0",
        "requests>=2.32.0",
        "torch>=2.2.0",
        "torchvision>=0.17.0",
        "facenet-pytorch==2.6.0",
    )
    # Bake weights into container image for instant cold starts
    .run_commands(
        "python -c \"from facenet_pytorch import InceptionResnetV1; InceptionResnetV1(pretrained='vggface2')\""
    )
    .add_local_python_source("config", "face_provider", "indexer", "main")
)

secrets = [modal.Secret.from_name("everframe-face-secrets")]


@app.function(
    image=image,
    secrets=secrets,
    gpu="T4",
    max_containers=20,
    scaledown_window=120,
    env={"FACE_WORKER_AUTOPOLL": "false"},
)
@modal.concurrent(max_inputs=8)
@modal.asgi_app()
def web_api():
    """Autoscaling HTTPS API serving /embed-selfie, /index/run, and /health."""
    from main import app as fastapi_app

    return fastapi_app


@app.function(
    image=image,
    secrets=secrets,
    cpu=2.0,
    memory=2048,
    schedule=modal.Period(minutes=1),
    timeout=180,
)
def scheduled_indexer():
    """Consumes queued face_index jobs separately from live guest selfie traffic."""
    from indexer import index_pending_jobs

    stats = index_pending_jobs(event_id=None, limit=25)
    print(f"[modal-indexer] {stats}")
    return stats
