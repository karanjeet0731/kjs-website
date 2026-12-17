# KJS Creative Public Self-Hosted AI Worker

The KJS website is the public front door. This worker runs on the owner's Mac and pulls jobs from the hosted Supabase queue over HTTPS. It sends jobs to local ComfyUI and uploads completed PNGs to a private Storage bucket through the KJS Edge Function.

## Architecture

`kjscreative.in` → `kjs-ai-jobs` Edge Function → `ai_image_jobs` queue → Mac worker → local ComfyUI → private Storage → signed preview URL.

No hosted image-generation API is used. The worker never exposes ComfyUI or the Mac's local ports to the public internet. Visitors do not need Tailscale, VPN software, or a local app.

## Mac requirements

- macOS with Python 3.
- ComfyUI Desktop build **KJS AI Studio** showing **Running**.
- Checkpoint `v1-5-pruned-emaonly.safetensors` installed and selectable in ComfyUI.
- Internet connection (the worker makes outbound HTTPS requests).

## Install and start

Open Terminal in a new window (leave ComfyUI running in its own window):

```bash
mkdir -p ~/KJS-AI-Worker
cd ~/KJS-AI-Worker
curl -L "https://raw.githubusercontent.com/karanjeet0731/kjs-website/main/public-ai-worker/worker.py" -o worker.py
KJS_AI_WORKER_TOKEN='REPLACE_WITH_YOUR_WORKER_TOKEN' python3 worker.py
```

Keep this Terminal window open. The worker will show **Waiting for public website jobs** and send a heartbeat to the queue.

To stop, press `Control + C`. To start it again, run the last command from `~/KJS-AI-Worker`.

## Important operating notes

- The Mac is the initial shared GPU host. All website visitors can submit jobs, but generation runs only when this Mac and ComfyUI are awake and the worker Terminal is running.
- Jobs are queued while the worker is offline and picked up when it reconnects.
- The queue serializes generation on this one Mac. It processes one image at a time.
- A failed job automatically refunds the image credit/free allowance.
- Generated images are stored in the private `kjs-ai-images` Supabase Storage bucket. The website receives time-limited signed preview URLs.
- Do not publish the worker token, add it to frontend code, or commit it to Git.
- Do not expose ComfyUI port 8188 or the worker's old localhost bridge to the public internet.

## Public availability

This design allows any visitor to use the website from desktop, iPhone, Android, or any browser without connecting directly to your Mac. It is not 24/7 if the Mac sleeps, shuts down, loses internet, or ComfyUI closes. For always-on availability or higher traffic, move this same worker to an always-on dedicated GPU host later; the website and job queue can remain unchanged.
