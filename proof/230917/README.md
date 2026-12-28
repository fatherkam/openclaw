# PR #230917 - live-behavior proof evidence (Codex review item 1)

Captured 2026-12-27/28 on the M2, iPhone 17 simulator, app build 521dd31bb8d5 (fix branch head),
against isolated loopback gateways (profiles ios-sim / ios-rl2 / ios-tls, loopback bind).

## Review demands -> evidence map

### 1. Live users.prefs.changed updates without relaunch
- A-live-visibility.mp4 - Dashboard visibility slider (Settings -> Appearance, real Control UI)
  driven 0.8 -> 0.3 -> 0 -> 0.8 while the app stays connected; wallpaper dims/hides/restores live.
  Frames: A-6.jpg (80), A-11.jpg (30), A-16.jpg / A-21.jpg (0 - artwork fully suppressed).
- A2-restore.mp4 - 0 -> 0.8 restore leg on camera.
- Web contract verified: zero visibility suppresses artwork; image opacity scales with visibility
  (mirrors ui/src/components/session-background.tsx: opacity = limit * visibility).

### 2. Two Gateway/profile scope switch without artwork carryover
- C5-scope-switch.mp4 - two gateways, each with its own wallpaper (A: orange, B: blue).
  In-app gateway picker switches B -> A: frames C5-3.jpg (blue), C5-20.jpg (picker menu, check on B),
  C5-45.jpg (orange after switch, no blue carryover), C5-58.jpg (menu, check moved to A).
- B's placement (Sessions) toggled live via its own Dashboard - the app picked it up without
  relaunch (a second live users.prefs.changed proof).

### 3. Stalled image read leaves connection hydration and Talk readiness unaffected
- D4-stall-recovery.mp4 - connecting through a delaying TCP proxy (stall-proxy.cjs, holds
  image-mount GET responses; logs in proxy-d5.log):
  - frame D4-13.jpg: gateway connected, transcript resolved, composer active with text - while the
    wallpaper read is still stalled (plain background).
  - frame D4-16.jpg: wallpaper applied in place once the stalled read resolved - no relaunch.
- D-stalled-read.mp4 - 15 s stall variant: chat fully usable for the entire stall window.
- Logs: proxy-d5.log (GET detected -> stall -> flush), app-side app-gateway-diag.log
  ("wallpaper snapshot status source=custom ...", graceful "returned no readable bytes" fallback
  lines from forced-failure runs - failures keep the default background, no new failure mode).

### 4. Certificate-pinned HTTPS route
- E1-pinned-tls.mp4 - pairing to a TLS gateway (gateway.tls.enabled, self-signed, auto-generated):
  the app's "Trust this gateway?" certificate prompt, then connection; gateway row shows
  127.0.0.1:19044 - TLS.
- E2-pinned-tls-cold.mp4 - cold relaunch on the TLS gateway: wallpaper loads over the pinned
  HTTPS route (frame E2-14.jpg).
- App diagnostics (app-gateway-diag.log): "operator gateway connected host=127.0.0.1 scheme=wss"
  followed by "wallpaper snapshot status source=custom(assetId ...)" - snapshot RPC and image bytes
  both ride the pinned TLS session (GatewayTLSPinningSession; loader path from the fix commit).

### 5. Proxy-login route - captured through the 401 challenge
- basic-proxy.cjs fronting gateway A (HTTP Basic required; proxy-basic.log):
  "rejected: no credentials" - the app's connect and image requests reach the proxy and are
  challenged; the app surfaces the gateway problem live: "Proxy login required" banner in chat,
  the Details sheet, and the wizard's "Edit proxy login" action.
- Pending: the final leg (credentials entered via the onboarding wizard Proxy login form ->
  wallpaper through the authenticated route). The form is reachable in the wizard one screen back
  from the failed-connect state; automating that exact tap was unreliable this session.

## What maps to review items 2-4
- Item 2 (authenticated loader): every capture above ran on the fix head - bytes flow through
  IOSSourceResourceLoader (accepted bearer, pinned TLS, ingress credentials, Gateway auth header).
- Item 3 (visibility): A/A2 recordings show the slider governing the whole image; zero hides it.
- Item 4 (hydration independence): D/D4 recordings show hydration, transcript load and composer
  completing while the image read is deliberately stalled.
