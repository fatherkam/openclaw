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

Every text item (`main`, `Message main`) is readable in all four. `Z2-visibility-0-light.jpg` is the same build at **0 % visibility**: a flat neutral canvas with no image tint (replaces the 2026-12-28 "zero" stills, which carried an orange tint on the older build). This is the Dashboard's palette-based opacity limit (`ChatWallpaperContrast.swift`, a port of `backgroundImageOpacityLimit`) applied before the style scrim; the limit itself is unit-tested against the exact brand palette in `ChatWallpaperContrastTests` (8 cases).

### None selected before an older read is released → canvas stays plain (rev-5 proof item)
Asset A (near-black) visible, dark mode, faded. With the proxy in `hold`, asset B (near-white) is uploaded; B's image GET is held. While held, the Dashboard sets the source to **None**. Then the proxy releases B's bytes.

Frame capture times are the simulator screenshot clock (UTC); proxy times are from `proxy-trace.txt`. E2 and E3 are byte-identical by design — nothing should change between them — so the ordering below is what proves the release landed in between.

| UTC | Source | Event |
|---|---|---|
| 18:00:56 | frame | `E0-baseline-A-visible.jpg` — A's lighter patches visible |
| 18:00:57 | proxy `#14–#16` | B uploaded; its image GETs **held** |
| 18:01:00 | frame | `E1-B-inflight-A-still-visible.jpg` — A still on screen, nothing flickers |
| 18:01:03 | proxy `#17–#18` | Dashboard → **None**; superseding refreshes also held |
| 18:01:06 | frame | `E2-None-selected-while-held.jpg` — canvas plain |
| 18:01:06.3 | proxy | all held reads **released, 85 233 bytes each** after 9.0 s |
| 18:01:10 | frame | `E3-after-release-canvas-stays-plain.jpg` — still plain, 3.7 s after the flush |

Diag, in order: `wallpaper snapshot source=custom` → `wallpaper image fetch returned no readable bytes` (a *superseded* refresh cancelled by the next `users.prefs.changed`; its `isCurrent()` is false so it never touches the display) → `wallpaper snapshot source=none` → **nothing** after the release. A published read logs nothing, so the frame is the proof: B's bytes arrived and did not render.

### Unreadable replacement clears visible artwork; a later good read of the same asset restores it (rev-5 proof item + P2)
Asset A (near-black) visible. Proxy set to `garbage`; asset C (near-white) uploaded. The proxy answers C's GET with `200 image/jpeg` and **4 106 undecodable bytes** (`#23–#25`). Then the proxy returns to `pass` and the same asset C is re-read after a style toggle (`#28–#30`).

| UTC | Source | Event |
|---|---|---|
| 18:02:27 | frame | `F0-baseline-A-visible.jpg` — A visible |
| 18:02:28 | proxy `#23–#25` | C's GETs answered `200 image/jpeg` with **4 106 undecodable bytes** |
| 18:02:32 | frame | `F1-B-undecodable-clears-A.jpg` — canvas plain, A cleared |
| 18:02:37 | proxy `#26` | mode → pass |
| 18:03:04 | proxy `#28–#30` | same asset C re-read after a style toggle, passed through |
| 18:03:14 | frame | `F2b-B-restored-faded.jpg` — C's darker patches visible |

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
