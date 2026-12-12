from __future__ import annotations

import asyncio
import base64
import binascii
import hmac
import io
import os

import modal

MODEL = "Qwen/Qwen3-VL-4B-Instruct"
CACHE = "/cache"
image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install(
        "torch==2.7.1",
        "torchvision==0.22.1",
        "transformers==4.57.3",
        "accelerate==1.12.0",
        "pillow==11.3.0",
        "fastapi[standard]==0.116.1",
    )
    .env({"HF_HOME": f"{CACHE}/huggingface"})
)

with image.imports():
    import torch
    from fastapi import HTTPException, Request
    from PIL import Image, UnidentifiedImageError
    from transformers import AutoProcessor, Qwen3VLForConditionalGeneration

app = modal.App("qwen3-vl-4b")
cache = modal.Volume.from_name("qwen3-vl-4b-cache", create_if_missing=True)


@app.cls(
    image=image,
    gpu=os.environ.get("QWEN3_VL_GPU", "L4,A10G").split(","),
    volumes={CACHE: cache},
    secrets=[modal.Secret.from_name("qwen3-vl-4b")],
    timeout=600,
    min_containers=0,
    max_containers=1,
    scaledown_window=60,
)
class VisionModel:
    @modal.enter()
    def load(self):
        self.processor = AutoProcessor.from_pretrained(MODEL)
        self.model = Qwen3VLForConditionalGeneration.from_pretrained(
            MODEL, dtype=torch.bfloat16, device_map="auto"
        ).eval()

    def generate(self, prompt: str, frames: list[str], max_tokens: int) -> str:
        content = [{"type": "text", "text": prompt}]
        for frame in frames:
            try:
                raw = base64.b64decode(frame, validate=True)
                if len(raw) > 5_000_000:
                    raise HTTPException(status_code=400, detail="An image is too large.")
                with Image.open(io.BytesIO(raw)) as img:
                    img.thumbnail((1024, 1024))
                    content.append({"type": "image", "image": img.convert("RGB")})
            except (binascii.Error, ValueError, UnidentifiedImageError, OSError):
                raise HTTPException(status_code=400, detail="Invalid image.")
        inputs = self.processor.apply_chat_template(
            [{"role": "user", "content": content}],
            tokenize=True,
            add_generation_prompt=True,
            return_dict=True,
            return_tensors="pt",
        ).to(self.model.device)
        with torch.inference_mode():
            output = self.model.generate(**inputs, max_new_tokens=max_tokens, do_sample=False)
        generated = output[:, inputs.input_ids.shape[1]:]
        return self.processor.batch_decode(generated, skip_special_tokens=True)[0].strip()

    @modal.fastapi_endpoint(method="POST")
    async def analyze(self, request: Request):
        token = os.environ.get("QWEN3_VL_WORKER_TOKEN", "").strip()
        provided = request.headers.get("authorization", "")
        if not token or not hmac.compare_digest(provided, f"Bearer {token}"):
            raise HTTPException(status_code=401, detail="Invalid worker token.")
        payload = await request.json()
        prompt = payload.get("prompt")
        frames = payload.get("images")
        max_tokens = payload.get("max_tokens", 512)
        if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 20000:
            raise HTTPException(status_code=400, detail="Invalid prompt.")
        if not isinstance(frames, list) or not 1 <= len(frames) <= 24 or not all(isinstance(frame, str) for frame in frames):
            raise HTTPException(status_code=400, detail="Provide 1 to 24 base64 images.")
        if not isinstance(max_tokens, int) or isinstance(max_tokens, bool) or not 1 <= max_tokens <= 2048:
            raise HTTPException(status_code=400, detail="Invalid max_tokens.")
        text = await asyncio.to_thread(self.generate, prompt, frames, max_tokens)
        return {"model": MODEL, "text": text}
