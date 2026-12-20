from dataclasses import dataclass
from io import BytesIO
import threading
from typing import List, Optional

import numpy as np
import torch
from facenet_pytorch import InceptionResnetV1, MTCNN
from PIL import Image, ImageOps


@dataclass
class DetectedFace:
    embedding: List[float]
    quality_score: float
    bbox: dict


class FaceQueryError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def _select_device() -> torch.device:
    if torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")


class _ModelInstance:
    """Thread-safe model pair so live guest search never blocks on background indexing."""

    def __init__(self, device: torch.device) -> None:
        self.device = device
        self.lock = threading.Lock()
        self.mtcnn = MTCNN(
            image_size=160,
            margin=16,
            min_face_size=40,
            thresholds=[0.6, 0.7, 0.7],
            factor=0.709,
            keep_all=True,
            post_process=True,
            device=device,
        )
        self.resnet = InceptionResnetV1(pretrained="vggface2").eval().to(device)


class FaceProvider:
    """Replaceable face detection + 512-d embedding provider.

    Uses separate model handles for live guest selfies vs. background indexing
    so indexing bursts never stall concurrent guests. Auto-uses CUDA GPU when
    deployed on GPU hosts (e.g., Modal T4) and falls back cleanly to CPU.

    IMPORTANT: Verify model-weight/dataset commercial licensing before public launch.
    """

    model_version = "facenet-vggface2-v1"

    def __init__(self) -> None:
        self.device = _select_device()
        self._search_model: Optional[_ModelInstance] = None
        self._index_model: Optional[_ModelInstance] = None
        self._init_lock = threading.Lock()

    def load(self) -> None:
        with self._init_lock:
            if self._search_model is None:
                self._search_model = _ModelInstance(self.device)
            if self._index_model is None:
                # Share weights on GPU (fast, low VRAM) or isolate on CPU for priority scheduling
                self._index_model = (
                    self._search_model
                    if self.device.type == "cuda"
                    else _ModelInstance(self.device)
                )

    @staticmethod
    def _decode_image(image_bytes: bytes, max_edge: int = 1600) -> Image.Image:
        img = Image.open(BytesIO(image_bytes))
        img = ImageOps.exif_transpose(img).convert("RGB")
        w, h = img.size
        longest = max(w, h)
        if longest > max_edge:
            scale = max_edge / float(longest)
            img = img.resize(
                (max(1, int(w * scale)), max(1, int(h * scale))),
                Image.Resampling.LANCZOS,
            )
        return img

    def _run(
        self,
        model: _ModelInstance,
        image_bytes: bytes,
        min_confidence: float,
        min_box_px: int,
        max_edge: int = 1600,
    ) -> List[DetectedFace]:
        img = self._decode_image(image_bytes, max_edge=max_edge)
        with model.lock:
            boxes, probs = model.mtcnn.detect(img)
            if boxes is None or probs is None or len(boxes) == 0:
                return []

            valid_boxes = []
            valid_probs = []
            for box, prob in zip(boxes, probs):
                if prob is None or float(prob) < min_confidence:
                    continue
                x1, y1, x2, y2 = [float(v) for v in box]
                if (x2 - x1) < min_box_px or (y2 - y1) < min_box_px:
                    continue
                valid_boxes.append([x1, y1, x2, y2])
                valid_probs.append(float(prob))

            if not valid_boxes:
                return []

            face_tensors = model.mtcnn.extract(img, np.array(valid_boxes), save_path=None)
            if face_tensors is None:
                return []

            if face_tensors.ndim == 3:
                face_tensors = face_tensors.unsqueeze(0)

            with torch.inference_mode():
                raw_embeddings = model.resnet(face_tensors.to(model.device)).cpu().numpy()

        faces: List[DetectedFace] = []
        for emb, prob, box in zip(raw_embeddings, valid_probs, valid_boxes):
            norm = float(np.linalg.norm(emb))
            if norm <= 1e-8 or not np.isfinite(norm):
                continue
            normalized = (emb / norm).astype(np.float32)
            faces.append(
                DetectedFace(
                    embedding=normalized.tolist(),
                    quality_score=round(prob, 4),
                    bbox={
                        "x1": round(box[0], 1),
                        "y1": round(box[1], 1),
                        "x2": round(box[2], 1),
                        "y2": round(box[3], 1),
                    },
                )
            )
        return faces

    def extract_faces(
        self,
        image_bytes: bytes,
        min_confidence: float = 0.88,
        min_box_px: int = 40,
    ) -> List[DetectedFace]:
        self.load()
        assert self._index_model is not None
        return self._run(
            self._index_model,
            image_bytes,
            min_confidence=min_confidence,
            min_box_px=min_box_px,
            max_edge=1600,
        )

    def extract_single_query_face(self, image_bytes: bytes) -> DetectedFace:
        self.load()
        assert self._search_model is not None
        # Selfies only need up to 960px — much faster latency under 100+ bursts
        faces = self._run(
            self._search_model,
            image_bytes,
            min_confidence=0.90,
            min_box_px=64,
            max_edge=960,
        )
        if len(faces) == 0:
            raise FaceQueryError(
                "no_face",
                "No clearly visible face detected. Please try a well-lit, front-facing selfie.",
            )
        if len(faces) > 1:
            raise FaceQueryError(
                "multiple_faces",
                "Multiple faces detected. For privacy, please submit a selfie showing only your own face.",
            )
        return faces[0]


provider = FaceProvider()
