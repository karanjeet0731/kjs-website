#!/usr/bin/env python3
"""KJS Creative local image-generation bridge for ComfyUI.

Runs only on 127.0.0.1. No hosted image-generation provider is used.
Requires ComfyUI Desktop to be running locally on port 8188.
"""
import base64
import json
import os
import random
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

HOST = "127.0.0.1"
PORT = int(os.environ.get("KJS_BRIDGE_PORT", "8189"))
COMFY_URL = os.environ.get("COMFYUI_URL", "http://127.0.0.1:8188").rstrip("/")
ALLOWED_ORIGINS = {
    "https://kjscreative.in",
    "https://www.kjscreative.in",
}
ALLOWED_ORIGINS.update(
    origin.strip()
    for origin in os.environ.get("KJS_ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
)
GENERATION_LOCK = threading.Lock()
MAX_BODY = 24 * 1024

RATIOS = {
    "1:1": (512, 512),
    "4:5": (512, 640),
    "3:2": (768, 512),
    "9:16": (512, 896),
}
NEGATIVE_PROMPT = (
    "blurry, low quality, distorted face, bad anatomy, extra fingers, "
    "extra limbs, deformed hands, watermark, text, unrealistic skin"
)


def comfy_request(path, payload=None, timeout=30):
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    headers = {"Accept": "application/json"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    request = Request(COMFY_URL + path, data=data, headers=headers)
    with urlopen(request, timeout=timeout) as response:
        raw = response.read()
        content_type = response.headers.get("Content-Type", "")
    if "application/json" in content_type or path.startswith("/history") or path == "/system_stats":
        return json.loads(raw.decode("utf-8")) if raw else {}
    return raw


def build_workflow(prompt, style, ratio):
    width, height = RATIOS.get(ratio, RATIOS["1:1"])
    style_suffix = {
        "Photorealistic": "photorealistic, realistic materials, natural detail",
        "Cinematic": "cinematic lighting, cinematic composition, film still",
        "3D render": "high quality 3D render, physically based materials",
        "Editorial design": "premium editorial art direction, refined composition",
        "Minimal product photography": "minimal commercial product photography, studio lighting",
        "Illustration": "high quality digital illustration, polished artwork",
    }.get(style, style)
    full_prompt = prompt if not style_suffix else prompt + ", " + style_suffix

    # API-format ComfyUI graph corresponding to the tested KJS Creative AI Flow.
    return {
        "1": {
            "class_type": "CheckpointLoaderSimple",
            "inputs": {"ckpt_name": "v1-5-pruned-emaonly.safetensors"},
        },
        "2": {
            "class_type": "CLIPTextEncode",
            "inputs": {"clip": ["1", 1], "text": full_prompt},
        },
        "3": {
            "class_type": "CLIPTextEncode",
            "inputs": {"clip": ["1", 1], "text": NEGATIVE_PROMPT},
        },
        "4": {
            "class_type": "EmptyLatentImage",
            "inputs": {"width": width, "height": height, "batch_size": 1},
        },
        "5": {
            "class_type": "KSampler",
            "inputs": {
                "model": ["1", 0],
                "positive": ["2", 0],
                "negative": ["3", 0],
                "latent_image": ["4", 0],
                "seed": random.randint(0, 2**32 - 1),
                "steps": 20,
                "cfg": 7.0,
                "sampler_name": "euler",
                "scheduler": "normal",
                "denoise": 1.0,
            },
        },
        "6": {
            "class_type": "VAEDecode",
            "inputs": {"samples": ["5", 0], "vae": ["1", 2]},
        },
        "7": {
            "class_type": "SaveImage",
            "inputs": {"images": ["6", 0], "filename_prefix": "KJS-AI-Studio"},
        },
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "KJSLocalAIBridge/1.0"

    def log_message(self, fmt, *args):
        # Avoid logging user prompts or request bodies.
        print("[KJS Local AI] " + (fmt % args))

    def _origin_allowed(self):
        origin = self.headers.get("Origin")
        return not origin or origin in ALLOWED_ORIGINS

    def _headers(self):
        origin = self.headers.get("Origin")
        if origin and origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")

    def _json(self, status, payload):
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self._headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _valid_host(self):
        # The bridge binds only to 127.0.0.1. Tailscale Serve proxies private
        # tailnet HTTPS requests to this loopback port and may preserve the
        # external *.ts.net Host header, so do not reject that proxy request.
        # The private tailnet ACL + exact website Origin allowlist provide
        # the cross-device access boundary. Never bind HOST to 0.0.0.0.

    def do_OPTIONS(self):
        if not self._valid_host() or not self._origin_allowed():
            return self._json(403, {"error": "This local origin is not allowed."})
        self.send_response(204)
        self._headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        if not self._valid_host() or not self._origin_allowed():
            return self._json(403, {"error": "This local origin is not allowed."})
        if self.path != "/health":
            return self._json(404, {"error": "Not found"})
        try:
            comfy_request("/system_stats", timeout=3)
            return self._json(200, {
                "ok": True,
                "comfyui": True,
                "model": "v1-5-pruned-emaonly.safetensors",
                "engine": "ComfyUI",
            })
        except Exception:
            return self._json(503, {
                "ok": False,
                "comfyui": False,
                "engine": "ComfyUI",
                "error": "ComfyUI is not responding at 127.0.0.1:8188. Start KJS AI Studio in ComfyUI Desktop.",
            })

    def do_POST(self):
        if not self._valid_host() or not self._origin_allowed():
            return self._json(403, {"error": "This local origin is not allowed."})
        if self.path != "/generate":
            return self._json(404, {"error": "Not found"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_BODY:
                return self._json(413, {"error": "Request is empty or too large."})
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            prompt = body.get("prompt", "")
            style = body.get("style", "Photorealistic")
            ratio = body.get("ratio", "1:1")
            if not isinstance(prompt, str) or not prompt.strip():
                return self._json(400, {"error": "Please enter an image prompt."})
            prompt = prompt.strip()
            if len(prompt) > 1800:
                return self._json(400, {"error": "Prompt must be 1,800 characters or fewer."})
            if not isinstance(style, str):
                style = "Photorealistic"
            if ratio not in RATIOS:
                ratio = "1:1"

            if not GENERATION_LOCK.acquire(blocking=False):
                return self._json(429, {"error": "Another image is currently generating on this Mac. Please wait."})
            started = time.time()
            try:
                graph = build_workflow(prompt, style, ratio)
                queued = comfy_request("/prompt", {
                    "prompt": graph,
                    "client_id": str(uuid.uuid4()),
                }, timeout=30)
                prompt_id = queued.get("prompt_id")
                if not prompt_id:
                    return self._json(502, {
                        "error": "ComfyUI rejected the workflow.",
                        "details": queued.get("error", "No prompt ID was returned."),
                    })

                deadline = time.time() + 360
                image_record = None
                while time.time() < deadline:
                    history = comfy_request("/history/" + prompt_id, timeout=15)
                    item = history.get(prompt_id, {})
                    outputs = item.get("outputs", {})
                    for node_output in outputs.values():
                        images = node_output.get("images", [])
                        if images:
                            image_record = images[0]
                            break
                    if image_record:
                        break
                    status = item.get("status", {})
                    if status.get("status_str") == "error":
                        messages = status.get("messages", [])
                        return self._json(500, {
                            "error": "ComfyUI could not complete this image. Check the ComfyUI console.",
                            "details": str(messages)[:1200],
                        })
                    time.sleep(1)

                if not image_record:
                    return self._json(504, {"error": "Image generation timed out. Check ComfyUI and try again."})

                query = urlencode({
                    "filename": image_record["filename"],
                    "subfolder": image_record.get("subfolder", ""),
                    "type": image_record.get("type", "output"),
                })
                image_bytes = comfy_request("/view?" + query, timeout=60)
                encoded = base64.b64encode(image_bytes).decode("ascii")
                return self._json(200, {
                    "success": True,
                    "model": "Stable Diffusion 1.5",
                    "duration_seconds": round(time.time() - started, 2),
                    "image": "data:image/png;base64," + encoded,
                })
            finally:
                GENERATION_LOCK.release()
        except HTTPError as e:
            detail = e.read().decode("utf-8", "replace")[:1200]
            return self._json(502, {"error": "ComfyUI returned an error.", "details": detail})
        except URLError:
            return self._json(503, {"error": "ComfyUI is not running. Start KJS AI Studio in ComfyUI Desktop."})
        except json.JSONDecodeError:
            return self._json(400, {"error": "Invalid JSON request."})
        except Exception as e:
            return self._json(500, {"error": "Local generation failed: " + str(e)[:500]})


def main():
    print("KJS Creative Local AI Bridge")
    print("Listening only on http://127.0.0.1:" + str(PORT))
    print("ComfyUI: " + COMFY_URL)
    print("Allowed website origins: " + ", ".join(sorted(ALLOWED_ORIGINS)))
    print("Keep this Terminal window open while generating images.")
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\\nStopping KJS Local AI Bridge…")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
