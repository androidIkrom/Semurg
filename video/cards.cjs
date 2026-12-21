// Semurg brand cards (story, intro, 4 problem cards, outro), the 2.5D stage and subtitle PNGs.
// Cards are filmed frame by frame at 60 fps by scrubbing every CSS animation (camera dolly included), never zoompan.
// Usage: node cards.cjs [all|cards|cards:p1,intro|subs|stage|callouts]
const fs = require("fs");
const { chromium } = require(process.env.PW_MODULE || "playwright");
const W = __dirname.replace(/\\/g, "/");
const only = process.argv[2] || "all";
const FPS = 60;
const DUR = JSON.parse(fs.readFileSync(W + "/durations.json", "utf8"));
const FONTS = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Rubik:wght@500..800&family=Inter:wght@400..800&display=swap">`;

const BASE_CSS = `
html,body{margin:0;padding:0;background:transparent} *{box-sizing:border-box}
body{font-family:Inter,Arial,sans-serif;color:#EEF1F6}
section{position:relative;width:1920px;height:1080px;overflow:hidden;
 background:radial-gradient(1000px 640px at 82% 12%, rgba(227,179,65,.16), transparent 70%),
 radial-gradient(800px 560px at 6% 100%, rgba(60,110,200,.20), transparent 70%),
 linear-gradient(140deg,#15233A 0%,#0E1726 60%,#0A111C 100%)}
.grid{position:absolute;inset:-200px;background-image:linear-gradient(rgba(238,241,246,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(238,241,246,.05) 1px,transparent 1px);background-size:72px 72px;mask-image:radial-gradient(ellipse at 50% 50%,#000 25%,transparent 75%)}
.cam{position:absolute;inset:0;perspective:1600px;perspective-origin:50% 45%}
.rig{position:absolute;inset:0;transform-style:preserve-3d}
h1,.disp{font-family:Rubik,'Arial Black',sans-serif;margin:0}
p{margin:0}
@keyframes rise{from{opacity:0;transform:translateY(40px)}}
@keyframes fade{from{opacity:0}}
@keyframes pop{from{opacity:0;transform:scale(.7)}}
@keyframes draw{from{stroke-dashoffset:1000}to{stroke-dashoffset:0}}
@keyframes shake{0%,100%{transform:rotate(0)}25%{transform:rotate(-10deg)}75%{transform:rotate(10deg)}}
@keyframes tiltin{from{opacity:0;transform:translateY(60px) rotate(-6deg) translateZ(-200px)}to{opacity:1;transform:rotate(-2deg)}}
@keyframes stamp{0%{opacity:0;transform:scale(1.8)}60%{opacity:1;transform:scale(.95)}100%{opacity:1;transform:scale(1)}}
@keyframes dolly{from{transform:translateZ(-60px) rotateY(-5deg) rotateX(2deg)}to{transform:translateZ(40px) rotateY(3deg) rotateX(-1deg)}}
@keyframes gridpan{from{transform:translate(0,0)}to{transform:translate(-72px,-36px)}}
@keyframes drift{from{transform:translate(0,0)}to{transform:translate(var(--dx),var(--dy))}}
@keyframes glow{0%,100%{filter:drop-shadow(0 0 0 rgba(227,179,65,0))}50%{filter:drop-shadow(0 0 28px rgba(227,179,65,.8))}}
.r{animation:rise 800ms cubic-bezier(.16,1,.3,1) both}
.f{animation:fade 900ms ease-out both}
.p{animation:pop 700ms cubic-bezier(.16,1,.3,1) both}
.gold{color:#E3B341}
`;
// camera wrapper: slow dolly for the whole card, grid pans in the opposite direction (parallax)
const scene = (dur, body, bg = "") => `<section><div class="grid" style="animation:gridpan ${dur}ms linear both"></div>${bg}
<div class="cam"><div class="rig" style="animation:dolly ${dur}ms cubic-bezier(.45,0,.55,1) both">${body}</div></div></section>`;

const STAR = (s = 120, extra = "") => `<svg width="${s}" height="${s}" viewBox="0 0 100 100" style="${extra}"><path d="M50 4 C54 36 64 46 96 50 C64 54 54 64 50 96 C46 64 36 54 4 50 C36 46 46 36 50 4Z" fill="#E3B341"/></svg>`;

const CASES = [
  ["TK-2026-91113", "Olmazor", 380, 330],
  ["TK-2026-92902", "Çilonzor", 760, 650],
  ["TK-2026-93802", "Yunusobod", 1300, 380],
];
const SOURCES = ["Aholi reyestri", "Avtotransport", "Mobil operatorlar", "Jinoiy işlar bazasi", "Murojaatlar", "Xavfsiz şahar", "Bank ötkazmalari", "Çegara", "Mahallalar"];
const CHIP_POS = [[120, 600], [700, 120], [1460, 170], [120, 820], [1180, 820], [1560, 640], [560, 900], [1620, 900], [980, 200]];
const CASE_CSS = `
.case{position:absolute;width:390px;padding:24px 28px;border-radius:22px;background:#15233A;border:2px solid #2A3B57;box-shadow:0 40px 70px -30px rgba(0,0,0,.8)}
.case .k{font-size:22px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#B7C3D6}
.case .n{font-family:Rubik;font-weight:700;font-size:34px;margin-top:8px}
.case .d{display:flex;align-items:center;gap:10px;margin-top:10px;font-size:26px;color:#E85D5D;font-weight:600}
.case .d i{width:14px;height:14px;border-radius:50%;background:#E85D5D}
.chip{position:absolute;padding:12px 22px;border-radius:999px;background:rgba(238,241,246,.07);border:1.5px solid rgba(238,241,246,.2);font-size:24px;font-weight:600;color:#B7C3D6;white-space:nowrap;animation:pop 600ms cubic-bezier(.16,1,.3,1) both, drift 5000ms linear both}
.q{position:absolute;font-family:Rubik;font-weight:800;font-size:110px;color:rgba(238,241,246,.5)}`;
const caseCards = (delay0, gap, gold = false) => CASES.map(([n, d, x, y], i) => `<div class="case p" style="left:${x}px;top:${y}px;animation-delay:${delay0 + i * gap}ms;${gold ? "border-color:#E3B341" : ""}"><div class="k">Öğirlik</div><div class="n">${n}</div><div class="d"><i></i>${d} tumani</div></div>`).join("");

function story() {
  const dur = DUR.story * 1000;
  const chips = SOURCES.map((s, i) => `<div class="chip" style="left:${CHIP_POS[i][0]}px;top:${CHIP_POS[i][1]}px;animation-delay:${3400 + i * 110}ms, ${3400 + i * 110}ms;--dx:${(CHIP_POS[i][0] - 900) * 0.06}px;--dy:${(CHIP_POS[i][1] - 520) * 0.06}px">${s}</div>`).join("");
  // dashed grey lines try to join the cases and stop short
  const tries = `<svg class="f" width="1920" height="1080" style="position:absolute;left:0;top:0;overflow:visible;animation-delay:6200ms">
   <path pathLength="1000" d="M560 420 C 640 520, 700 560, 760 600" fill="none" stroke="#5B6B86" stroke-width="5" stroke-dasharray="14 14" style="opacity:.8"/>
   <path pathLength="1000" d="M1100 690 C 1200 620, 1260 560, 1300 470" fill="none" stroke="#5B6B86" stroke-width="5" stroke-dasharray="14 14" style="opacity:.8"/></svg>
   <div class="q p" style="left:650px;top:470px;animation-delay:7000ms">?</div><div class="q p" style="left:1200px;top:560px;animation-delay:7200ms">?</div>`;
  return scene(dur, `
  <div class="r" style="position:absolute;left:150px;top:62px;animation-delay:200ms;font-family:Rubik;font-weight:700;font-size:64px;letter-spacing:-1px">Toşkent</div>
  ${caseCards(1300, 260)}${chips}${tries}`);
}

function cover(kind) {
  const dur = DUR[kind] * 1000;
  const intro = kind === "intro";
  // the gold thread links the three cases, then the star forms where the thread meets
  const thread = intro ? `<svg width="1920" height="1080" style="position:absolute;left:0;top:0;overflow:visible">
    <path pathLength="1000" d="M545 395 C 700 520, 760 640, 925 720 S 1300 560, 1465 445" fill="none" stroke="#E3B341" stroke-width="7" stroke-linecap="round" style="stroke-dasharray:1000;stroke-dashoffset:1000;animation:draw 1100ms cubic-bezier(.65,0,.35,1) both;animation-delay:200ms"/></svg>` : "";
  const fadeOut = intro ? `animation:fade 500ms ease-in reverse both;animation-delay:1250ms` : "";
  return scene(dur, `
  ${intro ? `<div style="position:absolute;inset:0;opacity:1;animation:fadeout 500ms ease-in both;animation-delay:1250ms">${caseCards(0, 0, true)}${thread}</div>` : ""}
  <div style="position:absolute;left:0;right:0;top:${intro ? 250 : 270}px;display:flex;flex-direction:column;align-items:center;text-align:center">
    ${intro ? `<div class="r" style="animation-delay:400ms;font-family:Rubik;font-weight:700;font-size:54px;color:#B7C3D6">Yeçim —</div>` : ""}
    <div class="p" style="display:flex;align-items:center;gap:36px;margin-top:20px;animation-delay:${intro ? 1500 : 300}ms">
      <div style="animation:glow 1800ms ease-in-out both;animation-delay:${intro ? 1500 : 300}ms">${STAR(150)}</div>
      <h1 style="font-size:180px;font-weight:700;letter-spacing:-5px;line-height:1">Semurğ</h1></div>
    <p class="r" style="animation-delay:${intro ? 2500 : 1300}ms;font-size:${intro ? 48 : 56}px;font-weight:700;margin-top:40px;max-width:1300px;line-height:1.25">${intro
      ? `Jamoat xavfsizligi uçun <span class="gold">yagona maʼlumot platformasi</span>`
      : `Tarqoq maʼlumotdan — <span class="gold">aniq qarorga</span>`}</p>
    ${intro
      ? `<div style="margin-top:46px;animation:stamp 650ms cubic-bezier(.2,.9,.3,1) both;animation-delay:4200ms;background:#E3B341;color:#0E1726;font-weight:800;font-size:34px;padding:16px 36px;border-radius:999px">PF-241 farmoni talabiga javob</div>`
      : `<p class="r" style="animation-delay:2200ms;margin-top:46px;font-size:36px;font-weight:600;color:#B7C3D6">androidikrom.github.io/Semurg</p>
         <p class="f" style="animation-delay:2600ms;margin-top:22px;font-size:26px;color:#8A97AD">Demo: sintetik maʼlumot · Jamoat xavfsizligi-2026</p>`}
  </div>`);
}

const PROBLEMS = [
  ["Maʼlumot 9 ta bazada tarqoq,", "bir odam har xil yozilgan", "bitta qidiruv barça bazalar böyiça"],
  ["Turli tumandagi işlar", "bitta guruhniki ekani körinmaydi", "işlarni umumiy dalil orqali boğlaydi"],
  ["Qidiruvdagi maşina kameraga tuşsa,", "uni topiş vaqt oladi", "kamerada körilişi bilan ogohlantiradi"],
  ["Çoralar odatda jinoyat sodir bölgandan", "keyin köriladi", "mahalla prognozi, PF-241 talabi"],
];
const CARD_CSS = `
.u{position:relative;display:inline-block;color:#E3B341}
.u svg{position:absolute;left:-2%;bottom:-22px;width:104%;height:32px;overflow:visible}
.u path{stroke-dasharray:1000;animation:draw 650ms cubic-bezier(.65,0,.35,1) both;animation-delay:1500ms}
.badge2{display:inline-flex;align-items:center;gap:14px;background:#C9423C;color:#EEF1F6;padding:12px 30px 12px 16px;border-radius:999px;font-weight:800;font-size:28px;letter-spacing:4px;text-transform:uppercase;box-shadow:0 16px 40px -14px rgba(201,66,60,.7)}
.badge2 i{width:42px;height:42px;border-radius:50%;background:#EEF1F6;color:#C9423C;display:flex;align-items:center;justify-content:center;font-style:normal;font-family:Rubik;font-weight:800;font-size:26px;animation:shake 500ms ease-in-out both;animation-delay:450ms}
.sol{display:inline-flex;align-items:center;gap:24px;margin-top:84px;background:#EEF1F6;color:#0E1726;border-radius:28px;padding:20px 38px 20px 24px;box-shadow:0 30px 60px -22px rgba(0,0,0,.7);transform:rotate(-2deg);animation:tiltin 800ms cubic-bezier(.16,1,.3,1) both}
.sol .ck{width:62px;height:62px;border-radius:50%;background:#2E9E6A;display:flex;align-items:center;justify-content:center;animation:pop 500ms cubic-bezier(.16,1,.3,1) both}
.sol p{font-weight:700;font-size:40px}
.sol b{font-family:Rubik;font-weight:700;color:#B8860B;margin-right:12px}
.bign{position:absolute;right:150px;top:60px;font-family:Rubik;font-weight:800;font-size:320px;line-height:1;color:rgba(238,241,246,.06);transform:translateZ(-300px)}`;
function problem(i) {
  const [a, b, sol] = PROBLEMS[i];
  const dur = DUR[`p${i + 1}`] * 1000;
  const solAt = Math.max(2300, Math.round(dur - 2200));
  return scene(dur, `
<div class="bign f">0${i + 1}</div>
<div style="position:absolute;left:160px;top:250px;width:1640px">
<div class="badge2 r"><i>!</i>${i + 1}‑muammo</div>
<h1 class="r" style="animation-delay:150ms;font-size:84px;font-weight:700;letter-spacing:-2px;line-height:1.16;margin-top:40px;max-width:1600px">${a}<br><span class="u">${b}<svg viewBox="0 0 400 34" preserveAspectRatio="none"><path pathLength="1000" d="M4 22C90 9 220 5 396 16" fill="none" stroke="#C9423C" stroke-width="12" stroke-linecap="round"/></svg></span></h1>
<div class="sol" style="animation-delay:${solAt}ms">${STAR(56)}<p><b>Semurğ:</b>${sol}</p><div class="ck" style="animation-delay:${solAt + 350}ms"><svg width="34" height="34" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div></div>
</div>`);
}

// 2.5D stage: a larger canvas so comp.py can pan it for parallax behind the floating product panel
const STAGE = `<section style="width:2200px;height:1240px"><div class="grid"></div></section>`;

const CALL_CSS = `body{width:1200px;height:600px} .lab{position:absolute;background:#E3B341;color:#0E1726;font-family:Inter;font-weight:800;font-size:36px;padding:12px 26px;border-radius:18px;box-shadow:0 16px 30px -12px rgba(0,0,0,.5);white-space:nowrap;transform:rotate(-3deg);border:3px solid #0E1726}`;
function callout(c) {
  const dirs = { dl: [-1, 1], dr: [1, 1], ul: [-1, -1], ur: [1, -1], l: [-1, 0], r: [1, 0], d: [0, 1], u: [0, -1] };
  const [dx, dy] = dirs[c.dir];
  return `<div class="lab" id="lab" style="left:${dx < 0 ? 560 : dx > 0 ? 120 : 380}px;top:${dy < 0 ? 400 : dy > 0 ? 100 : 270}px">${c.text}</div>
<svg id="arr" width="1200" height="600" style="position:absolute;left:0;top:0;overflow:visible;filter:drop-shadow(0 0 1.5px #0E1726) drop-shadow(0 0 1.5px #0E1726) drop-shadow(0 4px 6px rgba(0,0,0,.35))"></svg>
<script>
const L=document.getElementById('lab').getBoundingClientRect(), dx=${dx}, dy=${dy};
const sx = dx<0 ? L.left+30 : dx>0 ? L.right-30 : (L.left+L.right)/2, sy = dy<0 ? L.top+2 : dy>0 ? L.bottom-2 : (L.top+L.bottom)/2;
const ex = sx+dx*(dy?120:170), ey = sy+dy*(dx?120:150);
const mx = (sx+ex)/2 + (dy? -30*dy*(dx||1) : 0), my = (sy+ey)/2 + (dx? -45 : 0);
const a = Math.atan2(ey-my, ex-mx), h=26;
document.getElementById('arr').innerHTML = '<path d="M'+sx+' '+sy+' Q'+mx+' '+my+' '+ex+' '+ey+'" fill="none" stroke="#E3B341" stroke-width="8" stroke-linecap="round"/>'+
 '<path d="M'+(ex-h*Math.cos(a-0.5))+' '+(ey-h*Math.sin(a-0.5))+' L'+ex+' '+ey+' L'+(ex-h*Math.cos(a+0.5))+' '+(ey-h*Math.sin(a+0.5))+'" fill="none" stroke="#E3B341" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>';
window.__tip=[ex,ey];
</script>`;
}

const SUB_CSS = `body{width:1920px} .sb{display:inline-block;max-width:1560px;text-align:center;font-family:Inter;font-weight:600;font-size:40px;line-height:1.32;color:#EEF1F6;
background:rgba(10,17,28,.9);border:2px solid rgba(227,179,65,.35);border-radius:24px;padding:16px 36px 18px;box-shadow:0 18px 40px -12px rgba(0,0,0,.6)}
.sb b{color:#E3B341;font-weight:800} .wrap{display:flex;justify-content:center;padding:30px}`;

const page = (body, extra = "") => `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>${BASE_CSS}${extra}
@keyframes fadeout{from{opacity:1}to{opacity:0}}
*{animation-play-state:paused !important}</style></head><body>${body}</body></html>`;

(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const load = async (html) => {
    fs.writeFileSync(W + "/card.html", html);
    await p.goto("file:///" + W + "/card.html", { waitUntil: "networkidle" });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(300);
  };
  const pick = only.startsWith("cards:") ? only.slice(6).split(",") : null;
  const film = async (html, name, secs) => {
    if (pick && !pick.includes(name)) return;
    await load(html);
    const dir = `${W}/cards/${name}`;
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const n = Math.round(secs * FPS);
    for (let i = 0; i < n; i++) {
      const ms = (i * 1000) / FPS;
      await p.evaluate((ms) => { document.getAnimations().forEach((a) => { a.currentTime = ms; }); }, ms);
      await p.screenshot({ path: `${dir}/${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 92 });
    }
    console.log("card", name, n);
  };
  if (only === "all" || only.startsWith("cards")) {
    await film(page(story(), CASE_CSS), "story", DUR.story);
    await film(page(cover("intro"), CASE_CSS), "intro", DUR.intro);
    for (let i = 0; i < 4; i++) await film(page(problem(i), CARD_CSS), `p${i + 1}`, DUR[`p${i + 1}`]);
    await film(page(cover("outro"), CASE_CSS), "outro", DUR.outro);
  }
  if (only === "all" || only === "stage") {
    await p.setViewportSize({ width: 2200, height: 1240 });
    await load(page(STAGE)); await p.screenshot({ path: `${W}/stage_bg.png` });
    await p.setViewportSize({ width: 1920, height: 1080 });
    console.log("stage");
  }
  if (only === "all" || only === "callouts") {
    const calls = JSON.parse(fs.readFileSync(W + "/callouts.json", "utf8"));
    fs.rmSync(W + "/calls", { recursive: true, force: true }); fs.mkdirSync(W + "/calls");
    await p.setViewportSize({ width: 1200, height: 600 });
    const meta = {};
    for (const [i, c] of calls.entries()) {
      await load(page(callout(c), CALL_CSS + " section{display:none} *{animation:none !important}"));
      await p.screenshot({ path: `${W}/calls/${i}.png`, omitBackground: true });
      meta[i] = await p.evaluate(() => window.__tip);
    }
    fs.writeFileSync(W + "/calls/tips.json", JSON.stringify(meta));
    await p.setViewportSize({ width: 1920, height: 1080 });
    console.log("callouts", calls.length);
  }
  if (only === "all" || only === "subs") {
    const subs = JSON.parse(fs.readFileSync(W + "/subs.json", "utf8"));
    fs.rmSync(W + "/subs", { recursive: true, force: true }); fs.mkdirSync(W + "/subs");
    for (const s of subs) {
      await load(page(`<div class="wrap"><div class="sb">${s.html}</div></div>`, SUB_CSS + " section{display:none} *{animation:none !important}"));
      await p.locator(".wrap").screenshot({ path: `${W}/subs/${s.id}.png`, omitBackground: true });
    }
    console.log("subs", subs.length);
  }
  await b.close();
})();
