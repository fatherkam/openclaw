# PR #230917 — real-behavior proof, round 3 (2026-12-31)

Captured 2026-12-31 on the M2 against isolated loopback gateways built from PR head `256c050` (app build `ai.openclawfoundation.app…debug`, iPhone 17 Pro simulator, profile `ios-sim`). Wallpapers were swapped with `users.background.upload`; placement, style and visibility were driven live from the real Dashboard (Settings → Appearance). The image mount was routed through a mode-switching TCP proxy (`wp-proxy.cjs`, 127.0.0.1:19031 → gateway :19032) so a single image GET could be held or corrupted on demand. Loopback test gateways run no model, so no assistant reply could be generated; the chat surface's own text (header, composer placeholder) is what renders over the artwork in these frames.

Traces: `app-gateway-diag.txt` (GatewayDiagnostics from the paired app, full run) · `proxy-trace.txt` (image-mount GETs with mode and timing).

## Review ask → evidence

### Transcript contrast over high-visibility wallpapers (rev-5 P2)
Worst-case solid images at **100 % visibility**, both styles:

| Frame | Image | Mode | Style | What it shows |
|---|---|---|---|---|
| `C1-dark-light-faded.jpg` | near-black | light | faded | canvas stays pale; the image's lighter patches are the only visible trace |
| `C2-dark-light-fullbleed.jpg` | near-black | light | full bleed | uniform veil keeps the canvas light |
| `C3-bright-dark-faded.jpg` | near-white | dark | faded | canvas stays dark; the image's darker patches are faintly visible |
| `C4-bright-dark-fullbleed.jpg` | near-white | dark | full bleed | uniform veil keeps the canvas dark |

Every text item (`main`, `Message main`) is readable in all four. This is the Dashboard's palette-based opacity limit (`ChatWallpaperContrast.swift`, a port of `backgroundImageOpacityLimit`) applied before the style scrim; the limit itself is unit-tested against the exact brand palette in `ChatWallpaperContrastTests` (8 cases).

### None selected before an older read is released → canvas stays plain (rev-5 proof item)
Asset A (near-black) visible, dark mode, faded. With the proxy in `hold`, asset B (near-white) is uploaded; B's image GET is held. While held, the Dashboard sets the source to **None**. Then the proxy releases B's bytes.

| Frame | Moment | What it shows |
|---|---|---|
| `E0-baseline-A-visible.jpg` | A shown | A's lighter patches visible |
| `E1-B-inflight-A-still-visible.jpg` | B's GET held (`#14–#16`, 18:00:57) | A still on screen; nothing flickers while B is in flight |
| `E2-None-selected-while-held.jpg` | Dashboard → None (`#17–#18`, 18:01:03) | canvas plain |
| `E3-after-release-canvas-stays-plain.jpg` | proxy releases **85 233 bytes** to `#14–#16` after 9.0 s | canvas still plain — the superseded read is discarded |

Diag, in order: `wallpaper snapshot source=custom` → `wallpaper image fetch returned no readable bytes` (a *superseded* refresh cancelled by the next `users.prefs.changed`; its `isCurrent()` is false so it never touches the display) → `wallpaper snapshot source=none` → **nothing** after the release. A published read logs nothing, so the frame is the proof: B's bytes arrived and did not render.

### Unreadable replacement clears visible artwork; a later good read of the same asset restores it (rev-5 proof item + P2)
Asset A (near-black) visible. Proxy set to `garbage`; asset C (near-white) uploaded. The proxy answers C's GET with `200 image/jpeg` and **4 106 undecodable bytes** (`#23–#25`). Then the proxy returns to `pass` and the same asset C is re-read after a style toggle (`#28–#30`).

| Frame | Moment | What it shows |
|---|---|---|
| `F0-baseline-A-visible.jpg` | A shown | A visible |
| `F1-B-undecodable-clears-A.jpg` | C's GET → garbage 200 | canvas plain — A cleared |
| `F2b-B-restored-faded.jpg` | same asset C re-read in `pass` | C's darker patches visible |

Diag, in order: `wallpaper snapshot source=custom` → `wallpaper image undecodable; clearing previous artwork` (the decode gate in `refreshProfileWallpaper`) → `wallpaper snapshot source=custom` ×2 with no error (same asset, retried, rendered).

### Diagnostic summary carries no asset identifier (rev-5 P2 / security item, re-verified on a live trace)
`app-gateway-diag.txt` is the full run — 38 lines — and contains no asset id, token or non-loopback host. Every snapshot line reads `wallpaper snapshot source=<kind> presentation=<style> newSession=<bool> sessions=<bool>`.

### Previously 404-ing files
`proxy-basic.log` — the HTTP Basic challenge log from the 2026-12-28 run — is re-published here.

## Not captured this round

- **Approval request/resolution during a stalled live GET.** The loopback gateway runs no model, so no agent turn (and therefore no `exec.approval.requested`) can be produced. The mechanism is the one proven above: the `users.prefs.changed` handler now schedules the owned refresh instead of awaiting it, so a held image GET never occupies the operator subscription; the E-series shows a second live event being processed to completion *while* B's read was still held.
- **Successful wallpaper GET after HTTP Basic proxy login, and the pinned-TLS cold-launch GET result.** Both need the onboarding wizard's credential/certificate legs, which the pairing automation cannot drive reliably (same wall as 2026-12-28). Head `256c050` adds `wallpaper image read <n> bytes` on success (symmetric with the existing failure line), so one manual pairing on each route produces the exact trace requested.
- **iPad draft-vs-saved placement from Dashboard.** The pairing script's onboarding taps are iPhone-tuned; iPad lays the Apply button out differently. No saved session exists on a model-less gateway in any case.
- **Tailscale Serve with named roles.** Blocked on upstream #236551 (open, unmerged).
