"""Concurrent load test for Everframe face-worker (/embed-selfie or /health).

Usage:
  python load_test.py --url https://<worker-url> --concurrency 100 --image selfie.jpg
"""

import argparse
import asyncio
import os
import statistics
import time

import requests


async def _one_request(url: str, headers: dict, img_bytes: bytes | None, endpoint: str):
    t0 = time.perf_counter()
    try:
        def _send():
            if endpoint == "/health":
                return requests.get(f"{url}/health", timeout=60)
            return requests.post(
                f"{url}/embed-selfie",
                headers=headers,
                files={"selfie": ("selfie.jpg", img_bytes, "image/jpeg")},
                timeout=60,
            )

        res = await asyncio.to_thread(_send)
        dt = (time.perf_counter() - t0) * 1000.0
        return res.status_code, dt
    except Exception as exc:
        dt = (time.perf_counter() - t0) * 1000.0
        return f"ERR:{type(exc).__name__}", dt


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default=os.environ.get("FACE_WORKER_URL", "http://127.0.0.1:8001"))
    parser.add_argument("--concurrency", type=int, default=100)
    parser.add_argument("--image", default="")
    parser.add_argument("--secret", default=os.environ.get("FACE_WORKER_SECRET", ""))
    args = parser.parse_args()

    url = args.url.rstrip("/")
    endpoint = "/embed-selfie" if args.image else "/health"
    img_bytes = open(args.image, "rb").read() if args.image else None
    headers = {"Authorization": f"Bearer {args.secret}"} if args.secret else {}

    print(f"Firing {args.concurrency} simultaneous requests -> {url}{endpoint}")
    t_start = time.perf_counter()
    results = await asyncio.gather(
        *[_one_request(url, headers, img_bytes, endpoint) for _ in range(args.concurrency)]
    )
    total_ms = (time.perf_counter() - t_start) * 1000.0

    latencies = sorted(dt for _, dt in results)
    ok = sum(1 for code, _ in results if code == 200)
    errors = len(results) - ok

    def pct(p: float) -> float:
        idx = min(len(latencies) - 1, max(0, int(len(latencies) * p) - 1))
        return latencies[idx]

    print(f"Total wall time: {total_ms:.0f} ms")
    print(f"Success: {ok}/{len(results)} | Errors: {errors}")
    print(f"p50: {pct(0.50):.0f} ms | p95: {pct(0.95):.0f} ms | max: {latencies[-1]:.0f} ms | mean: {statistics.mean(latencies):.0f} ms")


if __name__ == "__main__":
    asyncio.run(main())
