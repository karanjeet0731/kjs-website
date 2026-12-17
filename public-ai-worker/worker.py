#!/usr/bin/env python3
"""KJS Creative self-hosted public image worker.

Runs on the user's Mac, polls the hosted KJS job queue over HTTPS, generates
with local ComfyUI, then uploads output to private Supabase Storage through the
authenticated KJS Edge Function. No hosted image-generation API is used.
"""
import base64
import json
import os
import platform
import random
import socket
import time
import uuid
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SUPABASE_FUNCTION = os.environ.get(
    "KJS_AI_FUNCTION_URL",
    "https://psxyqzgezjfzuawdyzmp.supabase.co/functions/v1/kjs-ai-jobs",
).rstrip("/")
WORKER_TOKEN = os.environ.get("KJS_AI_WORKER_TOKEN", "")
WORKER_ID = os.environ.get("KJS_AI_WORKER_ID", socket.gethostname() + "-kjs-ai")
COMFY_URL = os.environ.get("COMFYUI_URL", "http://127.0.0.1:8188").rstrip("/")
NEGATIVE_PROMPT = (
    "blurry, low quality, distorted face, bad anatomy, extra fingers, "
    "extra limbs, deformed hands, watermark, text, unrealistic skin"
)
RATIOS = {
    "1:1": (512, 512),
    "4:5": (512, 640),
    "3:2": (768, 512),
    "9:16": (512, 896),
}
STYLES = {
    "Photorealistic": "photorealistic, realistic materials, natural detail",
    "Cinematic": "cinematic lighting, cinematic composition, film still",
    "3D render": "high quality 3D render, physically based materials",
    "Editorial design": "premium editorial art direction, refined composition",
    "Minimal product photography": "minimal commercial product photography, studio lighting",
    "Illustration": "high quality digital illustration, polished artwork",
}


def request_json(url, payload=None, headers=None, timeout=30, method=None):
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    h = {"Accept": "application/json"}
    if data is not None:
        h["Content-Type"] = "application/json"
    if headers:
        h.update(headers)
    req = Request(url, data=data, headers=h, method=method)
    try:
        with urlopen(req, timeout=timeout) as response:
            raw = response.read()
        return json.loads(raw.decode("utf-8")) if raw else {}
    except HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:1000]
        raise RuntimeError("HTTP " + str(e.code) + ": " + detail) from e
    except URLError as e:
        raise RuntimeError("Connection failed: " + str(e.reason)) from e


def edge(path, payload=None, timeout=30):
    return request_json(
        SUPABASE_FUNCTION + path,
        payload,
        headers={"x-kjs-worker-token": WORKER_TOKEN},
        timeout=timeout,
    )


def comfy(path, payload=None, timeout=30):
    return request_json(COMFY_URL + path, payload, timeout=timeout)


def build_workflow(job):
    ratio = job.get("aspect_ratio", "1:1")
    width, height = RATIOS.get(ratio, RATIOS["1:1"])
    prompt = str(job.get("prompt", "")).strip()
    style = STYLES.get(job.get("style", "Photorealistic"), STYLES["Photorealistic"])
    if not prompt:
        raise RuntimeError("Job prompt is empty.")
    return {
        "1": {"class_type": "CheckpointLoaderSimple",
              "inputs": {"ckpt_name": "v1-5-pruned-emaonly.safetensors"}},
        "2": {"class_type": "CLIPTextEncode",
              "inputs": {"clip": ["1", 1], "text": prompt + ", " + style}},
        "3": {"class_type": "CLIPTextEncode",
              "inputs": {"clip": ["1", 1], "text": NEGATIVE_PROMPT}},
        "4": {"class_type": "EmptyLatentImage",
              "inputs": {"width": width, "height": height, "batch_size": 1}},
        "5": {"class_type": "KSampler",
              "inputs": {
                  "model": ["1", 0], "positive": ["2", 0],
                  "negative": ["3", 0], "latent_image": ["4", 0],
                  "seed": random.randint(0, 2**32 - 1),
                  "steps": 20, "cfg": 7.0,
                  "sampler_name": "euler", "scheduler": "normal",
                  "denoise": 1.0}},
        "6": {"class_type": "VAEDecode",
              "inputs": {"samples": ["5", 0], "vae": ["1", 2]}},
        "7": {"class_type": "SaveImage",
              "inputs": {"images": ["6", 0], "filename_prefix": "KJS-AI-Studio"}},
    }


def generate(job):
    workflow = build_workflow(job)
    queued = comfy("/prompt", {"prompt": workflow, "client_id": str(uuid.uuid4())}, timeout=30)
    prompt_id = queued.get("prompt_id")
    if not prompt_id:
        raise RuntimeError("ComfyUI rejected workflow: " + json.dumps(queued)[:700])

    deadline = time.time() + 600
    image_rec = None
    while time.time() < deadline:
        history = comfy("/history/" + prompt_id, timeout=20)
        item = history.get(prompt_id, {})
        for output in item.get("outputs", {}).values():
            imgs = output.get("images", [])
            if imgs:
                image_rec = imgs[0]
                break
        if image_rec:
            break
        status = item.get("status", {})
        if status.get("status_str") == "error":
            raise RuntimeError("ComfyUI generation failed: " + str(status.get("messages", []))[:900])
        time.sleep(1)
    if not image_rec:
        raise RuntimeError("ComfyUI generation timed out after 10 minutes.")

    query = urlencode({
        "filename": image_rec["filename"],
        "subfolder": image_rec.get("subfolder", ""),
        "type": image_rec.get("type", "output"),
    })
    image = comfy("/view?" + query, timeout=60)
    if not isinstance(image, (bytes, bytearray)):
        # request_json decodes JSON; use raw HTTP for binary image response below.
        req = Request(COMFY_URL + "/view?" + query, headers={"Accept": "image/png"})
        with urlopen(req, timeout=60) as response:
            image = response.read()
    if not image or len(image) > 6 * 1024 * 1024:
        raise RuntimeError("Generated PNG is empty or exceeds the 6 MB storage limit.")
    return bytes(image)


def comfy_image(job):
    # /view returns binary, so do not use the JSON helper.
    workflow = build_workflow(job)
    queued = comfy("/prompt", {"prompt": workflow, "client_id": str(uuid.uuid4())}, timeout=30)
    prompt_id = queued.get("prompt_id")
    if not prompt_id:
        raise RuntimeError("ComfyUI rejected workflow: " + json.dumps(queued)[:700])

    deadline = time.time() + 600
    record = None
    while time.time() < deadline:
        history = comfy("/history/" + prompt_id, timeout=20)
        item = history.get(prompt_id, {})
        for output in item.get("outputs", {}).values():
            if output.get("images"):
                record = output["images"][0]
                break
        if record:
            break
        if item.get("status", {}).get("status_str") == "error":
            raise RuntimeError("ComfyUI generation failed: " + str(item["status"].get("messages", []))[:900])
        time.sleep(1)

    if not record:
        raise RuntimeError("ComfyUI generation timed out after 10 minutes.")
    query = urlencode({
        "filename": record["filename"],
        "subfolder": record.get("subfolder", ""),
        "type": record.get("type", "output"),
    })
    req = Request(COMFY_URL + "/view?" + query, headers={"Accept": "image/png"})
    with urlopen(req, timeout=60) as response:
        image = response.read()
    if not image or len(image) > 6 * 1024 * 1024:
        raise RuntimeError("Generated PNG is empty or exceeds the 6 MB upload limit.")
    return image


def process(job):
    job_id = job["id"]
    started = time.time()
    print("[KJS AI] Processing job " + job_id, flush=True)
    try:
        image = comfy_image(job)
        edge("/worker/complete", {
            "jobId": job_id,
            "workerId": WORKER_ID,
            "durationSeconds": round(time.time() - started, 2),
            "imageBase64": base64.b64encode(image).decode("ascii"),
        }, timeout=120)
        print("[KJS AI] Completed job " + job_id, flush=True)
    except Exception as e:
        message = str(e)[:450]
        print("[KJS AI] Failed job " + job_id + ": " + message, flush=True)
        try:
            edge("/worker/fail", {"jobId": job_id, "error": message}, timeout=30)
        except Exception as report_error:
            print("[KJS AI] Could not report failure: " + str(report_error), flush=True)


def main():
    if len(WORKER_TOKEN) < 32:
        raise SystemExit("Set KJS_AI_WORKER_TOKEN before starting the worker.")
    print("KJS Creative Public Self-Hosted AI Worker")
    print("Worker ID: " + WORKER_ID)
    print("Queue: " + SUPABASE_FUNCTION)
    print("ComfyUI: " + COMFY_URL)
    comfy("/system_stats", timeout=5)
    edge("/worker/heartbeat", {"workerId": WORKER_ID}, timeout=15)
    print("Connected. Waiting for public website jobs. Keep this Terminal open.", flush=True)

    last_heartbeat = 0
    while True:
        try:
            if time.time() - last_heartbeat >= 10:
                edge("/worker/heartbeat", {"workerId": WORKER_ID}, timeout=15)
                last_heartbeat = time.time()
            result = edge("/worker/claim", {"workerId": WORKER_ID}, timeout=30)
            job = result.get("job")
            if job:
                process(job)
            else:
                time.sleep(2)
        except KeyboardInterrupt:
            print("\\nStopping KJS AI worker.", flush=True)
            break
        except Exception as e:
            print("[KJS AI] Queue connection error: " + str(e)[:500], flush=True)
            time.sleep(5)


if __name__ == "__main__":
    main()
