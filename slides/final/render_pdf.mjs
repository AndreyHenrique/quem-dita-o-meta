// Gera entrega/apresentacao.pdf a partir dos slides em slides/final/deck, sem depender do editor online.
// Uso (na raiz do repositório, com Microsoft Edge e Node 22 ou mais novo):
//   node slides/final/render_pdf.mjs
// Também confere se algum elemento sai da área útil do slide e salva uma imagem de cada um em --png=<pasta>.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.join(HERE, "deck", "project");
const OUT = path.resolve(HERE, "..", "..", "entrega", "apresentacao.pdf");
const PNG = process.argv.find(a => a.startsWith("--png="))?.slice(6);
// Endereço de cada imagem no deck online -> arquivo local em slides/final/assets.
const BLOBS = {
  c7f91a37d545b2be4b104fa124ed9bb6: "rede.png", "0222dfdd5f6ca4a218c33eba23e6f128": "paralelas.png",
  "8ab223073e81206d3260cd4acde225d5": "coord-historia.png", a24e1ce7eb40e6720480b88885a3056d: "coord-explorador.png",
  "0e6567d162baa8761c97db726210eeaf": "q1-ano-a-ano.png", "6ca9ce381fc7336c3ae9cfb40c407100": "h1-adocao.png",
  "9c79867d24a5dfbbbf744dd443c7cc45": "q3-sotaque.png", "9121602eb7b82fc96f6512bd6da8e4b0": "h2-viradas.png",
  "7f07b0a1f8f733a5a7468cb084ac7405": "h3-posicoes.png",
};

const deck = JSON.parse(fs.readFileSync(path.join(PROJECT, "deck.json"), "utf8"));
const css = fs.readFileSync(path.join(PROJECT, "deck.css"), "utf8");
const slides = deck.order.map(id => fs.readFileSync(path.join(PROJECT, "slides", `${id}.html`), "utf8")
  .replace(/<aside>[\s\S]*?<\/aside>/g, "")
  .replace(/\/_blob\/([0-9a-f]{32})/g, (_, h) => pathToFileURL(path.join(HERE, "assets", BLOBS[h])).href));
const fonts = [...new Set(Object.values(deck.faces).map(f => f.href))].map(h => `<link rel="stylesheet" href="${h}">`).join("");
const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${deck.title}</title>${fonts}<style>
@page { size: 1920px 1080px; margin: 0; }
html, body { margin: 0; padding: 0; background: #070707; }
h1, h2, h3, p { margin: 0; }
table { border-collapse: collapse; }
th, td { text-align: left; padding: .35em .6em; border-bottom: 1px solid #2A2A2D; vertical-align: middle; }
th { color: #F0E6D2; font-weight: 600; }
x-shape { display: block; flex: 0 0 auto; }
x-shape[kind="arrow-right"] { clip-path: polygon(0 28%, 60% 28%, 60% 0, 100% 50%, 60% 100%, 60% 72%, 0 72%); }
body { counter-reset: page; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
${css}
section { position: relative; width: 1920px; height: 1080px; overflow: hidden; break-after: page; }
.rise { animation: none !important; }
</style></head><body>${slides.join("\n")}</body></html>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "deck-"));
const page = path.join(tmp, "deck.html");
fs.writeFileSync(page, html);

const exe = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find(p => fs.existsSync(p));
const PORT = 9336;
const edge = spawn(exe, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(tmp, "perfil")}`, "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let target;
for (let i = 0; i < 40 && !target; i++) {
  await sleep(500);
  try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(t => t.type === "page"); } catch {}
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener("open", r, { once: true }));
let id = 0; const waiting = new Map();
ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); } });
const send = (method, params = {}) => new Promise(r => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async code => (await send("Runtime.evaluate", { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true })).result.result.value;

await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: pathToFileURL(page).href });
await sleep(4000);
await run("await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode().catch(() => {})));");

const report = await run(`
  const out = [];
  for (const s of document.querySelectorAll('section')) {
    const box = s.getBoundingClientRect();
    const footer = s.querySelector('.foot');
    let bottom = 0, right = 0; const cut = [];
    for (const e of s.querySelectorAll('*')) {
      if (e.closest('.foot, .pg')) continue;
      const r = e.getBoundingClientRect(); if (!r.width && !r.height) continue;
      bottom = Math.max(bottom, r.bottom - box.top); right = Math.max(right, r.right - box.left);
      if (['P','H1','H2','TD','TH'].includes(e.tagName) && e.scrollWidth > e.clientWidth + 2 && e.clientWidth) cut.push(e.textContent.slice(0, 40));
    }
    const broken = [...s.querySelectorAll('img')].filter(i => !i.naturalWidth).length;
    out.push({ id: s.id, bottom: Math.round(bottom), right: Math.round(right), limit: footer ? 920 : 952, cut, broken });
  }
  return { fonts: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family).filter((v, i, a) => a.indexOf(v) === i), slides: out };`);

let problems = 0;
for (const s of report.slides) {
  const bad = s.bottom > s.limit || s.right > 1793 || s.cut.length || s.broken;
  if (bad) problems++;
  console.log(`${bad ? "REVER" : "ok   "} ${s.id.padEnd(13)} base ${String(s.bottom).padStart(4)}/${s.limit}  direita ${s.right}/1792${s.cut.length ? "  cortado: " + s.cut.join(" | ") : ""}${s.broken ? "  imagem faltando" : ""}`);
}
console.log("fontes carregadas:", report.fonts.join(", ") || "nenhuma", "| slides com problema:", problems);

if (PNG) {
  fs.mkdirSync(PNG, { recursive: true });
  for (let i = 0; i < report.slides.length; i++) {
    const shot = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 1080 * i, width: 1920, height: 1080, scale: 0.5 }, captureBeyondViewport: true });
    fs.writeFileSync(path.join(PNG, `${String(i + 1).padStart(2, "0")}-${report.slides[i].id}.png`), Buffer.from(shot.result.data, "base64"));
  }
}

const pdf = await send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, Buffer.from(pdf.result.data, "base64"));
console.log("PDF:", path.relative(process.cwd(), OUT), Math.round(fs.statSync(OUT).size / 1024), "KB");
ws.close(); edge.kill();
