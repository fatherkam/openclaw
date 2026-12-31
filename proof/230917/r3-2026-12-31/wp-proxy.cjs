// Mode-switching proxy for wallpaper proof captures.
// LISTEN 19031 (app's paired port) -> UPSTREAM 19032 (gateway).
// /tmp/wp-proxy-mode: "pass" (default) | "hold" | "garbage"
// Only image-mount GETs (/__openclaw__/users/background/<id>, non-WebSocket) are affected;
// everything else (WS upgrade, Dashboard HTTP, RPC) pipes straight through.
const net = require("node:fs").existsSync("/tmp/wp-proxy-mode") ? require("node:net") : require("node:net");
const fs = require("node:fs");
const LISTEN = 19031, UP = { host: "127.0.0.1", port: 19032 };
const MODE_FILE = "/tmp/wp-proxy-mode";
const mode = () => { try { return fs.readFileSync(MODE_FILE, "utf8").trim(); } catch { return "pass"; } };
const ts = () => new Date().toISOString().slice(11, 23);
const log = (m) => console.log(`[${ts()}] ${m}`);
// JPEG magic + truncated body: passes the loader's image/* + nonempty checks, fails UIImage decode.
const GARBAGE = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]), Buffer.alloc(4096, 0x5a)]);
let seq = 0;
const server = net.createServer((client) => {
  const upstream = net.connect(UP);
  const id = ++seq;
  let buffered = Buffer.alloc(0), routed = false, held = [], holding = false, holdTimer = null;
  const cleanup = () => { if (holdTimer) clearInterval(holdTimer); held = []; try { client.destroy(); } catch {} try { upstream.destroy(); } catch {} };
  client.on("error", cleanup);
  upstream.on("error", () => { if (!holding) cleanup(); });
  client.on("close", cleanup);
  // While holding, the gateway closing its side must not tear down the app's
  // socket: the held bytes are already captured and still release on mode change.
  upstream.on("close", () => { if (!holding) cleanup(); });
  client.on("data", (d) => {
    if (routed) return;
    buffered = Buffer.concat([buffered, d]);
    const end = buffered.indexOf("\r\n\r\n"); if (end < 0) return;
    const head = buffered.slice(0, end).toString("latin1");
    const firstLine = head.split("\r\n")[0];
    const isImageMount = /^GET \/__openclaw__\/users\/background\//.test(firstLine) && !/upgrade:\s*websocket/i.test(head);
    routed = true;
    if (isImageMount) {
      const m = mode();
      const asset = (firstLine.match(/background\/([A-Za-z0-9_-]+)/) || [])[1] || "?";
      log(`#${id} image-mount GET asset=${asset.slice(0, 8)} mode=${m}`);
      if (m === "garbage") {
        client.write(`HTTP/1.1 200 OK\r\nContent-Type: image/jpeg\r\nContent-Length: ${GARBAGE.length}\r\nConnection: close\r\n\r\n`);
        client.write(GARBAGE); log(`#${id} responded 200 with ${GARBAGE.length} undecodable bytes`);
        setTimeout(cleanup, 200); return;
      }
      if (m === "hold") {
        upstream.write(buffered); buffered = Buffer.alloc(0); holding = true;
        upstream.on("data", (chunk) => { held.push(chunk); });
        const started = Date.now();
        holdTimer = setInterval(() => {
          if (mode() !== "hold") {
            clearInterval(holdTimer);
            const total = held.reduce((n, c) => n + c.length, 0);
            for (const c of held) client.write(c);
            log(`#${id} released after ${((Date.now() - started) / 1000).toFixed(1)}s; flushed ${total} bytes`);
            held = []; holding = false;
            setTimeout(() => { try { client.end(); } catch {} try { upstream.destroy(); } catch {} }, 300);
          }
        }, 150);
        return;
      }
    }
    upstream.write(buffered); buffered = Buffer.alloc(0);
    client.pipe(upstream);
    if (!holding) upstream.pipe(client);
  });
  upstream.on("data", (d) => { if (!routed) client.write(d); });
});
server.listen(LISTEN, "127.0.0.1", () => log(`listening ${LISTEN} -> ${UP.port}; mode=${mode()}`));
