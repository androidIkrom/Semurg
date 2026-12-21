// Records the Semurg demo scenes with CDP screencast (JPEG frames + timestamps + camera events).
// The site is static (synthetic data, no backend); every scene starts in a fresh, logged-in context.
// Usage: node rec.cjs [scene,...|all]
const fs = require("fs");
const { chromium } = require(process.env.PW_MODULE || "playwright");
const BASE = process.env.BASE || "http://localhost:4317/Semurg/";
const W = __dirname.replace(/\\/g, "/");
const DPR = 1.75;
let EV = [];
const ev = (type, extra = {}) => EV.push({ t: Date.now() / 1000, type, ...extra });
const R = (b) => b && { x: b.x, y: b.y, w: b.width ?? b.w, h: b.height ?? b.h };
const sleep = (p, ms) => p.waitForTimeout(ms);

const INIT = `
(() => {
  if (window.__cur) return; window.__cur = 1;
  const mk = () => {
    const st = document.createElement('style');
    st.textContent = 'html{scrollbar-width:none} ::-webkit-scrollbar{display:none}';
    document.documentElement.appendChild(st);
    const c = document.createElement('div');
    c.id = '__cursor';
    c.innerHTML = '<svg width="34" height="34" viewBox="0 0 24 24"><path d="M4 2l16 9-7 2-3 7z" fill="#EEF1F6" stroke="#0E1726" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, {position:'fixed', left:'-100px', top:'-100px', zIndex:2147483647, pointerEvents:'none', transition:'transform .08s', filter:'drop-shadow(0 3px 6px rgba(0,0,0,.5))'});
    document.documentElement.appendChild(c);
    addEventListener('mousemove', e => { c.style.left = (e.clientX-6)+'px'; c.style.top = (e.clientY-4)+'px'; }, true);
    addEventListener('mousedown', e => {
      c.style.transform = 'scale(.85)';
      const r = document.createElement('div');
      Object.assign(r.style, {position:'fixed', left:(e.clientX-28)+'px', top:(e.clientY-28)+'px', width:'56px', height:'56px', borderRadius:'50%', border:'4px solid #E3B341', background:'rgba(227,179,65,.28)', zIndex:2147483646, pointerEvents:'none', transition:'transform .5s ease-out, opacity .5s ease-out'});
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = 'scale(1.8)'; r.style.opacity = '0'; });
      setTimeout(() => r.remove(), 600);
    }, true);
    addEventListener('mouseup', () => { c.style.transform = ''; }, true);
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', mk); else mk();
})();`;

async function panel(page, src, minW = 300) {
  return page.evaluate(([src, minW]) => {
    const rx = new RegExp(src, "i");
    const els = [...document.querySelectorAll("main *")].filter(e => e.offsetParent !== null && [...e.childNodes].some(n => n.nodeType === 3 && rx.test(n.textContent)));
    let el = els[0]; if (!el) return null;
    while (el && el !== document.body) {
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      const bg = cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent";
      if (r.width >= minW && (bg || cs.boxShadow !== "none" || cs.borderTopWidth !== "0px")) return { x: r.x, y: r.y, w: r.width, h: r.height };
      el = el.parentElement;
    }
    return null;
  }, [src, minW]);
}
async function rect(loc) { await loc.scrollIntoViewIfNeeded().catch(() => {}); return R(await loc.boundingBox()); }
const union = (a, b, p = 16) => a && b ? { x: Math.min(a.x, b.x) - p, y: Math.min(a.y, b.y) - p, w: Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x) + 2 * p, h: Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y) + 2 * p } : a || b;

async function startRec(page, name) {
  const dir = `${W}/frames/${name}`;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const meta = []; let n = 0;
  cdp.on("Page.screencastFrame", async (f) => {
    const file = `${dir}/${String(n++).padStart(5, "0")}.jpg`;
    fs.writeFileSync(file, Buffer.from(f.data, "base64"));
    meta.push([file, f.metadata.timestamp]);
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  const vp = page.viewportSize();
  const dpr = await page.evaluate(() => devicePixelRatio);
  EV = [];
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: Math.round(vp.width * dpr), maxHeight: Math.round(vp.height * dpr), everyNthFrame: 1 });
  await page.evaluate(() => { document.body.style.outline = "0 solid transparent"; requestAnimationFrame(() => { document.body.style.outline = ""; }); });
  return async () => {
    await page.waitForTimeout(300);
    await cdp.send("Page.stopScreencast").catch(() => {});
    await cdp.detach().catch(() => {});
    const end = Date.now() / 1000;
    fs.writeFileSync(`${W}/frames/${name}.json`, JSON.stringify({ t0: meta[0]?.[1], end, dpr, vp, frames: meta.map(m => m[1]), ev: EV }, null, 1));
    console.log("rec", name, meta.length, "frames", (end - (meta[0]?.[1] ?? end)).toFixed(1) + "s");
  };
}

async function moveTo(page, loc, { steps = 28 } = {}) {
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  const b = await loc.boundingBox();
  if (!b) throw new Error("no box");
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y, { steps });
  return { x, y };
}
async function click(page, loc, opts) {
  await moveTo(page, loc, opts);
  await sleep(page, 180);
  ev("click");
  await page.mouse.down(); await sleep(page, 80); await page.mouse.up();
}
async function scroll(page, dy, steps = 30, ms = 1200) {
  for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, dy / steps); await sleep(page, ms / steps); }
}
const go = async (page, hash, ms = 2200) => { await page.evaluate((h) => { location.hash = h; }, hash); await sleep(page, ms); };

async function fresh(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: DPR });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  await page.goto(BASE + "#/kirish", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Tergovçi sifatida kiriş/ }).click();
  await sleep(page, 1200);
  return page;
}

(async () => {
  const want = (process.argv[2] || "all").split(",");
  const on = (n) => want.includes("all") || want.includes(n);
  const br = await chromium.launch({ channel: "chrome", headless: true, args: [`--force-device-scale-factor=${DPR}`] });
  const done = (n) => console.log("ok", n);
  try {
    // ---------- 1 Topadi: Cyrillic search -> one person, five spellings with their sources ----------
    if (on("search")) {
      const p = await fresh(br);
      await go(p, "#/qidiruv");
      await p.mouse.move(1000, 300);
      const stop = await startRec(p, "search");
      await sleep(p, 500);
      const box = p.getByPlaceholder(/Ism, PINFL, telefon/);
      ev("zoom", { r: union(await rect(box), await rect(p.getByRole("button", { name: /^Qidiriş$/ }).first()), 60) });
      await click(p, box);
      await p.keyboard.type("Шерзод Каримов", { delay: 70 });
      await sleep(p, 300);
      await click(p, p.getByRole("button", { name: /^Qidiriş$/ }).first());
      await sleep(p, 900);
      ev("unzoom"); await sleep(p, 300);
      const res = p.locator("main").getByRole("link", { name: /Şerzod Karimov/ }).first();
      await res.waitFor({ timeout: 15000 });
      ev("zoom", { r: await panel(p, "Moslik", 500) || await rect(res) });
      ev("ding");
      await sleep(p, 2200);
      ev("unzoom");
      await click(p, res);
      await sleep(p, 1500);
      const fis = await rect(p.locator("main").getByText("F.I.Ş.", { exact: true }).first());
      const last = await rect(p.locator("main").getByText(/shaxslar\[\]\.fio/).first());
      ev("zoom", { r: union(fis, last, 20) });
      await sleep(p, 600);
      ev("spot", { r: union(await rect(p.locator("main").getByText(/manbadagi yoziliş/).first()), last, 8), d: 2.6 });
      ev("ding");
      await sleep(p, 3200);
      await stop(); done("search");
      await p.context().close();
    }

    // ---------- 2 Boğlaydi: linked cases with evidence, merge stays with the investigator ----------
    if (on("cases")) {
      const p = await fresh(br);
      await go(p, "#/ishlar/case%3AA1");
      await p.mouse.move(900, 250);
      const stop = await startRec(p, "cases");
      await sleep(p, 600);
      const linked = await panel(p, "Boğliq işlar", 600);
      await scroll(p, 260, 20, 900);
      await sleep(p, 400);
      ev("zoom", { r: await panel(p, "Boğliq işlar", 600) || linked });
      ev("ding");
      await sleep(p, 2600);
      const merge = p.getByRole("button", { name: /bitta tergovga birlaştiriş/ });
      ev("spot", { r: await rect(merge), d: 1.8 });
      await moveTo(p, merge);
      await sleep(p, 1300);
      ev("unzoom");
      await sleep(p, 600);
      await stop(); done("cases");
      await p.context().close();
    }

    // ---------- 2b Boğlaydi: the graph and the shortest path in gold ----------
    if (on("graph")) {
      const p = await fresh(br);
      await go(p, "#/ishlar/case%3AA1");
      await p.getByRole("button", { name: /Guruhni grafda/ }).click();
      await sleep(p, 3500);
      await p.mouse.move(800, 300);
      const stop = await startRec(p, "graph");
      await sleep(p, 900);
      const sel = p.locator("main select").last();
      await moveTo(p, sel); ev("click");
      await sel.selectOption({ label: "Şaxs: Şerzod Karimov" });
      await sleep(p, 500);
      await click(p, p.getByRole("button", { name: "Yöl boşi" }));
      await sleep(p, 400);
      await moveTo(p, sel); ev("click");
      await sel.selectOption({ label: "Şaxs: Tamara Hakimova" });
      await sleep(p, 500);
      await click(p, p.getByRole("button", { name: "Yöl oxiri" }));
      await sleep(p, 400);
      await click(p, p.getByRole("button", { name: "Yölni topiş" }));
      await sleep(p, 900);
      const cv = await rect(p.locator("main canvas").first());
      ev("zoom", { r: cv ? { x: cv.x + 40, y: cv.y + 60, w: cv.w - 80, h: cv.h - 120 } : null });
      ev("ding");
      await sleep(p, 3400);
      await stop(); done("graph");
      await p.context().close();
    }

    // ---------- 3 Ogohlantiradi: camera alert -> route on the map ----------
    if (on("camera")) {
      const p = await fresh(br);
      // warm the map tile cache off camera so the route does not open on grey tiles
      await go(p, "#/xarita?object=vehicle%3A01B707SA", 6000);
      await go(p, "#/ogohlantirishlar");
      await p.mouse.move(900, 300);
      const stop = await startRec(p, "camera");
      await sleep(p, 600);
      ev("zoom", { r: await panel(p, "Qidiruvdagi avtomobil", 600) });
      ev("ding");
      await sleep(p, 2400);
      ev("unzoom");
      await click(p, p.getByRole("link", { name: "Xaritada körsatiş" }).first());
      await p.waitForLoadState("networkidle").catch(() => {});
      await sleep(p, 1800);
      const route = await panel(p, "Kamera izi", 200);
      const map = await rect(p.locator(".leaflet-container").first());
      ev("zoom", { r: union(map, route, 4) });
      ev("ding");
      await sleep(p, 1600);
      ev("spot", { r: route, d: 2.0 });
      await sleep(p, 2400);
      await stop(); done("camera");
      await p.context().close();
    }

    // ---------- 3b Video qidiruv: clothing colour filter -> real clip with boxes -> face similarity ----------
    if (on("vsearch")) {
      const p = await fresh(br);
      await go(p, "#/video-qidiruv", 3000);
      await p.mouse.move(900, 300);
      const stop = await startRec(p, "vsearch");
      await sleep(p, 500);
      const upper = p.locator("main").getByRole("button", { name: /^qizil$/ }).first();
      const upperChip = upper.count ? upper : p.locator("main").getByText("qizil", { exact: true }).first();
      await click(p, upperChip);
      await sleep(p, 400);
      await click(p, p.locator("main").getByText("Faqat yuzi aniqlanganlar").first());
      await sleep(p, 700);
      const card = p.locator("main").getByText("Kuzatuv #240").first();
      ev("zoom", { r: { x: 520, y: 40, w: 910, h: 512 } });
      ev("ding");
      await sleep(p, 1500);
      ev("unzoom");
      await click(p, card);
      await sleep(p, 900);
      const vid = p.locator("main video").first();
      await vid.scrollIntoViewIfNeeded().catch(() => {});
      await sleep(p, 300);
      ev("zoom", { r: await rect(vid) });
      await sleep(p, 2600);
      ev("unzoom");
      const fb = p.getByRole("button", { name: /Öxşaş yuzlarni topiş/ }).first();
      await click(p, fb);
      await sleep(p, 600);
      const dlg = p.locator("[role=dialog], dialog").first();
      await click(p, dlg.locator("label").filter({ hasText: /Qidiruvdagi şaxsni aniqlaş/ }).first());
      await sleep(p, 300);
      await click(p, dlg.getByRole("button", { name: /Asos bilan oçiş/ }));
      await sleep(p, 900);
      const head = p.locator("main").getByText("Öxşaş yuzlar", { exact: true }).first();
      const hb = await head.boundingBox();
      await p.mouse.move(900, 500);
      if (hb) await scroll(p, Math.max(0, hb.y - 140), 30, 1100);
      await sleep(p, 400);
      const items = p.locator("main").getByText(/öxşaşlik/);
      const n = await items.count();
      const faces = union(await rect(head), n ? R(await items.nth(n - 1).boundingBox()) : null, 20);
      ev("zoom", { r: faces ? { x: faces.x, y: faces.y, w: Math.max(faces.w, 700), h: Math.min(faces.h, 640) } : null });
      ev("ding");
      await sleep(p, 3200);
      await stop(); done("vsearch");
      await p.context().close();
    }

    // ---------- 4 Oldindan köradi: Bobur MFY forecast, then recommendations ----------
    if (on("forecast")) {
      const p = await fresh(br);
      await go(p, "#/prognoz?scope=mahalla&id=TK-olmazor-m004&type=street_theft", 3000);
      await p.mouse.move(1000, 250);
      const stop = await startRec(p, "forecast");
      await sleep(p, 700);
      const chart = await panel(p, "Keyingi oy", 800);
      ev("zoom", { r: chart ? { x: chart.x, y: chart.y, w: chart.w, h: Math.min(chart.h, 520) } : null });
      ev("ding");
      await sleep(p, 3200);
      ev("unzoom");
      await p.mouse.move(900, 500);
      await scroll(p, 620, 30, 1300);
      await sleep(p, 500);
      ev("zoom", { r: await panel(p, "Tavsiyalar", 900) });
      await sleep(p, 600);
      ev("spot", { r: await rect(p.locator("main").getByText(/Keçki soatlarda piyoda patrul/).first()), d: 2.4 });
      await sleep(p, 3000);
      await stop(); done("forecast");
      await p.context().close();
    }

    // ---------- 5 Audit: sensitive field opens only with a purpose and lands in the log ----------
    if (on("audit")) {
      const p = await fresh(br);
      await go(p, "#/obyekt/person/person%3A00020260000001");
      await p.mouse.move(900, 300);
      await scroll(p, 420, 10, 300);
      await sleep(p, 500);
      const stop = await startRec(p, "audit");
      await sleep(p, 500);
      const show = p.locator("main").getByRole("button", { name: "Körsatiş" }).first();
      ev("spot", { r: await rect(show), d: 1.0 });
      await click(p, show);
      await sleep(p, 700);
      const dlg = p.locator("[role=dialog], dialog").first();
      ev("zoom", { r: await rect(dlg) });
      await sleep(p, 900);
      await click(p, dlg.locator("label").filter({ hasText: /Jinoiy iş böyiça/ }).first());
      await sleep(p, 500);
      await click(p, dlg.getByRole("button", { name: /Asos bilan oçiş/ }));
      await sleep(p, 900);
      ev("unzoom");
      await sleep(p, 900);
      await go(p, "#/audit", 1800);
      const row = await rect(p.locator("main tr").filter({ hasText: /Maxfiy maydon oçildi/ }).first());
      ev("zoom", { r: row ? { x: row.x - 10, y: row.y - 60, w: row.w + 20, h: row.h + 120 } : null });
      ev("ding");
      await sleep(p, 3000);
      await stop(); done("audit");
      await p.context().close();
    }
  } catch (e) {
    console.error("FAIL", e.message.split("\n")[0]);
    for (const c of br.contexts()) for (const pg of c.pages()) await pg.screenshot({ path: `${W}/FAIL-${Math.random().toString(36).slice(2, 6)}.png` }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await br.close();
  }
})();
