# KJS Creative Local AI Bridge

This small local service connects the KJS Creative website to ComfyUI running on the same Mac.

- No hosted image-generation API is used.
- It listens only on `127.0.0.1` (your Mac), not on your Wi-Fi/LAN interface.
- It expects ComfyUI Desktop at `http://127.0.0.1:8188`.
- It uses the local checkpoint `v1-5-pruned-emaonly.safetensors`.

## Requirements

1. macOS with Python 3 installed (`python3 --version`).
2. ComfyUI Desktop installed and the **KJS AI Studio** build showing **Running**.
3. The model file available in ComfyUI's shared `models/checkpoints` folder.

## Start the bridge

Open Terminal, then run:

```bash
cd /path/to/kjs-website/local-ai-bridge
python3 server.py
```

Keep Terminal open while you use the image generator. To stop the bridge, press `Control + C`.

Check the local health endpoint in your browser:

`http://127.0.0.1:8189/health`

It should return JSON with `"comfyui": true`.

## Website use

Open the KJS Creative AI Image Generator on the same Mac. The page connects to this bridge at `http://127.0.0.1:8189`. The browser may ask permission to access a local network device; allow it for KJS Creative.

The bridge allows only these website origins by default:

- `https://kjscreative.in`
- `https://www.kjscreative.in`

For a Vercel preview origin, set `KJS_ALLOWED_ORIGINS` before starting the bridge, e.g.:

```bash
KJS_ALLOWED_ORIGINS="https://your-preview-domain.vercel.app" python3 server.py
```

## Troubleshooting

- **ComfyUI not responding:** Start the KJS AI Studio build in ComfyUI Desktop and confirm it shows Running.
- **Port 8188 unavailable:** Check ComfyUI Desktop's local backend port. Set `COMFYUI_URL` if your build uses another local address.
- **Browser cannot connect:** Keep this bridge running, allow local network access in the browser, and open the production website on the same Mac.
- **Port 8189 already in use:** Start with `KJS_BRIDGE_PORT=8190 python3 server.py` and update the website bridge URL accordingly.

This bridge does not make your Mac a public GPU server. Other visitors cannot use your local model unless you separately configure secure remote hosting.


## Connect an iPhone or another trusted device privately

The bridge still binds only to `127.0.0.1`; do not change it to `0.0.0.0` and do not use Tailscale Funnel.

1. Install Tailscale on the Mac and iPhone, then sign both into the same private tailnet.
2. Keep ComfyUI Desktop and `python3 server.py` running on the Mac.
3. On the Mac, open another Terminal tab and run:

   ```bash
   tailscale serve --bg 8189
   tailscale serve status
   ```

4. Copy the private HTTPS URL printed by Tailscale Serve (it ends in `.ts.net`).
5. On the iPhone, open the KJS Creative AI Image Generator in Safari. Make sure the Tailscale app is connected.
6. In **CONNECT YOUR MAC**, paste the private HTTPS URL and tap **Connect**.

The website stores this URL only in that browser's local storage. Tap **This device** to return to `127.0.0.1:8189` on the Mac itself.

Tailscale Serve is private to devices in your tailnet; it is not public Funnel. Do not share or publish the `.ts.net` address outside your trusted devices.
