// Renders each job in a headless Chrome over its debugging port and writes <outdir>/<name>.png.
// Jobs that already have a file are skipped, so a run that stopped can be started again.
// usage: node render.mjs <port> <jobs.json> <outdir> [name-regex]
import fs from "node:fs";
const [port, jobsFile, outdir, filter] = process.argv.slice(2);
const jobs = JSON.parse(fs.readFileSync(jobsFile, "utf8")).filter((j) => !filter || new RegExp(filter).test(j.name));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const page = "file://" + new URL("./render.html", import.meta.url).pathname;
const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pending = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Runtime.enable");
await send("Page.navigate", { url: page });
for (let i = 0; i < 80; i++) { await wait(250); const ok = (await send("Runtime.evaluate", { expression: "window.ready===true", returnByValue: true })).result?.result?.value; if (ok) break; }
const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails || r.error) console.log("EXC", JSON.stringify(r.result?.exceptionDetails?.exception?.description || r.error || r.result?.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
const log = await ev("window.shaderLog");
if (log) { console.log("SHADER ERROR\n" + log); ws.close(); await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`); process.exit(1); }
fs.mkdirSync(outdir, { recursive: true });
// After a lost GPU context the page is loaded again; the pause keeps the check from reading the old document.
const load = async () => { await send("Page.navigate", { url: "about:blank" }); await wait(1500); await send("Page.navigate", { url: page }); await wait(800); for (let i = 0; i < 80; i++) { await wait(250); const ok = (await send("Runtime.evaluate", { expression: "typeof window.renderScene==='function'&&window.ready===true", returnByValue: true })).result?.result?.value; if (ok) break; } };
ws.addEventListener("close", () => { console.log("connection to the browser closed"); process.exit(2); });
for (const j of jobs) {
  if (fs.existsSync(`${outdir}/${j.name}.png`)) continue;
  let url, tiles = j.tiles || 12;
  for (let attempt = 0; attempt < 4; attempt++) {
    url = await ev(`renderScene(${JSON.stringify({ ...j, tiles })})`);
    if (url && url.startsWith("data:")) break;
    tiles *= 2; await load();
  }
  const ms = await ev("window.lastMs");
  if (!url || !url.startsWith("data:")) { console.log(j.name, "FAILED", url); continue; }
  fs.writeFileSync(`${outdir}/${j.name}.png`, Buffer.from(url.split(",")[1], "base64"));
  console.log(j.name, Math.round(ms) + "ms", "tiles " + tiles);
}
await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`);
process.exit(0);
