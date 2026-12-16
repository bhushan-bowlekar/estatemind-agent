// ===============================
// components/insights/engine.ts
// ===============================
// Draws the Market insights page inside one element (browser only: Chart.js + Leaflet).
//
// Two modes:
//   explore -> every chart shows the whole market; a click offers ("Open in chat?") to ask
//              the chat about those flats
//   find    -> a click adds a filter and every chart redraws with it ("Find my home");
//              the sticky bar collects the filters and asks for the best picks at the end
// Each chart uses all filters except its own (so you can still switch city on the city chart).
// The "How to read it" / "Did you know?" lists are worked out from the data shown.
// ===============================

import { Chart, registerables, type ActiveElement, type ChartEvent, type ChartOptions, type Plugin } from "chart.js";
import type * as Leaflet from "leaflet";

import {
  AREA, BHK, BUDGET, CCOL, CITY, FKEYS, PSF, SIDE, by, cap, cr, esc, inr, kk, logFit, match, med, nm, pct, q,
  type FKey, type Filters, type Flat, type Market,
} from "@/lib/insights";

Chart.register(...registerables);

type Deps = {
  market: Market;
  L: typeof Leaflet;
  ask: (question: string) => void; // asks this in the Market insights chat
  chatNote: () => string; // which chat the answer goes to (HTML, shown in the "Open in chat?" card)
  note: (text: string) => void; // short toast
};

// Lucide icons as SVG strings (this page builds HTML, not React elements)
const ICONS: Record<string, string> = {
  compass: '<path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"/><circle cx="12" cy="12" r="10"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  click: '<path d="M14 4.1 12 6"/><path d="m5.1 8-2.9-.8"/><path d="m6 12-1.9 2"/><path d="M7.2 2.2 8 5.1"/><path d="M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z"/>',
  book: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  bulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  reset: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  size: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
  ruler: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>',
  calc: '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M8 6h8"/><path d="M16 14v4"/><path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/><path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/>',
};
const icon = (n: string, size = 16) =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

const CHARTS = [
  { id: "hm", t: "Price by city and flat size", q: "What does each flat size cost per sq.ft in each city?", hint: "Click a box" },
  { id: "bud", t: "Budget finder", q: "Where can you afford the flat you want?", hint: "Move the sliders, click a station" },
  { id: "map", t: "Station price map", q: "Where along the lines is it affordable?", hint: "Click a circle" },
  { id: "line", t: "Price along a railway line", q: "How fast do prices fall as you move away from town?", hint: "Click a point" },
  { id: "ew", t: "Station prices, East vs West", q: "What does each side of the station cost?", hint: "Click a bar" },
  { id: "gap", t: "East vs West gap", q: "Which side of the station should you buy on?", hint: "Click a bar" },
  { id: "uc", t: "Ready vs under construction", q: "Is a new, under-construction flat cheaper than a ready one?", hint: "Click a dot or a city" },
  { id: "sp", t: "Price spread per locality", q: "Is a locality always expensive, or just a few flats?", hint: "Click a row" },
  { id: "ry", t: "Rent yield by station", q: "Where does renting out pay best?", hint: "Click a bar" },
  { id: "sc", t: "Size vs price", q: "Are you paying more than usual for this size?", hint: "Click a dot" },
];

const GRID = "#edf1ef";
const SHAPE = ["circle", "triangle", "rect", "rectRot"] as const;
const DASH = [[], [2, 4], [7, 4], [9, 3, 2, 3]];
const shapeSVG = (i: number, c: string) =>
  `<svg width="12" height="12" viewBox="0 0 12 12">${[`<circle cx="6" cy="6" r="5" fill="${c}"/>`, `<path d="M6 1 11 11H1Z" fill="${c}"/>`, `<rect x="1.5" y="1.5" width="9" height="9" fill="${c}"/>`, `<path d="M6 0.5 11.5 6 6 11.5 0.5 6Z" fill="${c}"/>`][i]}</svg>`;

/** Clickable chart element under the pointer -> pointer cursor. */
const pointer = (e: ChartEvent, els: ActiveElement[]) => {
  const t = e.native?.target as HTMLElement | undefined;
  if (t) t.style.cursor = els.length ? "pointer" : "default";
};
const onPick = (cb: (el: ActiveElement) => void) => (_e: ChartEvent, els: ActiveElement[]) => {
  if (els.length) cb(els[0]);
};

export function mountInsights(root: HTMLElement, deps: Deps): () => void {
  const { market: M, L, ask, note, chatNote } = deps;
  const F = M.flats, ST = M.stations, D = M.data;
  const state = {
    mode: "explore" as "explore" | "find", f: {} as Filters, rankBy: "price" as "price" | "psf",
    bud: BUDGET.length - 1, areaI: 0, psfI: PSF.length - 1,
    line: "western", ewMetric: "psf", scColor: "city", scBhk: null as number | null, scHide: [] as number[], ucCity: null as number | null,
  };
  const linked = () => state.mode === "find";
  const sub = (except: FKey[]) => (linked() ? F.filter((x) => match(x, state.f, except)) : F);
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>("#ins-" + id)!;
  const setList = (id: string, items: (string | null | false | undefined)[]) =>
    ($(id).innerHTML = items.filter(Boolean).map((x) => `<li>${x}</li>`).join(""));
  const charts: { destroy(): void }[] = [];
  const keep = <T extends { destroy(): void }>(c: T) => (charts.push(c), c);
  const stripe = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 8;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fde3d5"; x.fillRect(0, 0, 8, 8);
    x.strokeStyle = "#f47230"; x.lineWidth = 2.5;
    x.beginPath(); x.moveTo(0, 8); x.lineTo(8, 0); x.moveTo(-2, 2); x.lineTo(2, -2); x.moveTo(6, 10); x.lineTo(10, 6); x.stroke();
    return x.createPattern(c, "repeat")!;
  })();

  Chart.defaults.font.family = getComputedStyle(root).fontFamily;
  Chart.defaults.color = "#5b6b64";
  Chart.defaults.plugins.legend.display = false;
  Chart.defaults.animation = false;
  Chart.defaults.maintainAspectRatio = false;

  // ---------- the click ----------
  /** Explore: offer to ask the chat about these flats. Find my home: add the filter and redraw. */
  function act(partial: Filters, why?: string) {
    if (!linked()) {
      const S = F.filter((x) => match(x, partial));
      return confirmAsk(groupInfo(S, partial), () => askFor(S, partial));
    }
    Object.assign(state.f, partial);
    render();
    const n = F.filter((x) => match(x, state.f)).length;
    note(`${why || M.label(partial)}: ${n.toLocaleString()} flats left. All charts are updated.`);
  }
  function askFor(S: Flat[], f: Filters) {
    const question = M.askGroup(S, f, state.rankBy);
    if (question) ask(question);
    else note("No flats match that. Try removing a filter.");
  }

  // ---------- Explore: "Open in chat?" card next to the click ----------
  type AskInfo = { title: string; stats: [string, string][]; text: string } | null;
  let lastPt = { x: innerWidth / 2, y: innerHeight / 2 }, noAsk = false;
  const track = (e: PointerEvent) => { lastPt = { x: e.clientX, y: e.clientY }; };
  document.addEventListener("pointerdown", track, true);
  function groupInfo(S: Flat[], f: Filters): AskInfo {
    if (!S.length) return null;
    const t = M.label(f).replace(/, (in|near|under|at) /g, " $1 ");
    return {
      title: t[0].toUpperCase() + t.slice(1),
      stats: [[S.length.toLocaleString(), "flats"], [cr(med(S.map((x) => x.p))), "typical price"], [kk(med(S.map((x) => x.psf))), "typical /sq.ft"]],
      text: `The Copilot will show the <b>3 cheapest, 3 typical and 3 premium</b> flats, ranked by ${state.rankBy === "psf" ? "₹ per sq.ft" : "total price"}.`,
    };
  }
  function flatInfo(x: Flat): AskInfo {
    const am = M.areaMed.get(x.ar), d = am ? (x.psf / am - 1) * 100 : 0;
    return {
      title: cap(x.pj || D.areas[x.ar]),
      stats: [[cr(x.p), BHK(x.b)], [x.a.toLocaleString(), "sq.ft"], [kk(x.psf), Math.abs(d) < 8 ? "fair for the area" : d < 0 ? `${Math.round(-d)}% below area` : `${Math.round(d)}% above area`]],
      text: "The Copilot will check if this flat is <b>fairly priced</b> and show <b>similar flats nearby</b>.",
    };
  }
  function confirmAsk(info: AskInfo, go: () => void) {
    if (!info) return note("No flats match that. Try removing a filter.");
    if (noAsk) return go();
    closeAsk();
    const el = document.createElement("div");
    el.className = "askpop"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Open in chat?");
    el.innerHTML = `<div class="ah">${icon("chat", 17)}<b>Open in chat?</b><button class="ax" aria-label="Close">${icon("x", 15)}</button></div>
      <div class="at">${esc(info.title)}</div>
      <div class="as">${info.stats.map(([v, l]) => `<div><b>${esc(v)}</b><small>${esc(l)}</small></div>`).join("")}</div>
      <p>${info.text}</p><p class="cn">${chatNote()}</p>
      <div class="ab"><button class="ghost" data-no>Not now</button><button class="primary" data-yes>${icon("chat", 15)} Open in chat</button></div>
      <label class="anote"><input type="checkbox"> Don't ask again (open the chat straight away)</label>`;
    root.appendChild(el);
    const w = el.offsetWidth, h = el.offsetHeight;
    let x = lastPt.x + 14, y = lastPt.y + 14;
    if (x + w > innerWidth - 12) x = lastPt.x - w - 14;
    if (y + h > innerHeight - 12) y = innerHeight - h - 12;
    el.style.left = Math.max(12, x) + "px"; el.style.top = Math.max(12, y) + "px";
    el.querySelector<HTMLElement>("[data-yes]")!.onclick = () => { noAsk = el.querySelector<HTMLInputElement>("input")!.checked; closeAsk(); go(); };
    el.querySelector<HTMLElement>("[data-no]")!.onclick = closeAsk;
    el.querySelector<HTMLElement>(".ax")!.onclick = closeAsk;
    el.querySelector<HTMLElement>("[data-yes]")!.focus();
    setTimeout(() => document.addEventListener("pointerdown", outside, true));
  }
  function outside(e: PointerEvent) { if (!root.querySelector(".askpop")?.contains(e.target as Node)) closeAsk(); }
  function closeAsk() { root.querySelector(".askpop")?.remove(); document.removeEventListener("pointerdown", outside, true); }
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeAsk(); };
  document.addEventListener("keydown", onKey);

  function clearKey(key: FKey) {
    delete state.f[key];
    if (key === "maxP") state.bud = BUDGET.length - 1;
    if (key === "maxPsf") state.psfI = PSF.length - 1;
    if (key === "minA") state.areaI = 0;
    render();
  }

  // ---------- page skeleton ----------
  const card = (c: (typeof CHARTS)[number], i: number) => `<section class="card" id="ins-c-${c.id}">
    <header><div class="step">${i + 1}</div><div><h3>${c.t}</h3><p>${c.q}</p></div><span class="hint">${icon("click", 14)}<span class="hintTxt"></span></span></header>
    <div class="body" id="ins-b-${c.id}"></div>
    <details class="read"><summary>${icon("book")} How to read this chart, and what it reveals<span class="chev">${icon("chevron")}</span></summary>
    <div class="readbody"><div class="how"><h4>${icon("eye", 14)} How to read it</h4><ul id="ins-how-${c.id}"></ul></div>
    <div class="wow"><h4>${icon("bulb", 14)} Did you know?</h4><ul id="ins-wow-${c.id}"></ul></div></div></details></section>`;
  root.innerHTML = `<div class="top">
      <div><h1>Market insights</h1><p class="sub">${F.length.toLocaleString()} flats around ${ST.length} railway stations in Mumbai, Thane, Navi Mumbai and Palghar</p></div>
      <div class="mode" role="tablist" aria-label="How the charts behave">
        <button role="tab" data-mode="explore">${icon("compass", 20)}<span><b>Explore</b><small>Each chart on its own</small></span></button>
        <button role="tab" data-mode="find">${icon("route", 20)}<span><b>Find my home</b><small>Every click narrows all charts</small></span></button>
      </div>
    </div>
    <div class="note"><span id="ins-modeNote"></span><span class="rank">Picks ranked by <span class="seg" id="ins-rank"><button data-r="price">Total price</button><button data-r="psf">₹ per sq.ft</button></span></span></div>
    ${CHARTS.map(card).join("")}
    <section class="card finish"><div class="finish-l"><div class="step">✓</div><div><h3>Your shortlist</h3><p id="ins-finishTxt"></p><div id="ins-finishChips" class="chips"></div></div></div>
      <button class="primary big" id="ins-finishBtn">${icon("chat", 18)} Show my best picks in chat</button></section>
    <p class="foot">Figures are medians of listing prices, not valuations. Station = the locality's nearest suburban railway station. Rent is estimated from each locality's rent range.</p>
    <div id="ins-bar" class="bar" hidden><div class="bar-l"><span class="count"><b id="ins-barCount">0</b> flats match</span><div id="ins-barChips" class="chips"></div></div>
      <div class="bar-r"><button id="ins-reset" class="ghost">${icon("reset", 14)} Reset</button><button id="ins-barBtn" class="primary">${icon("chat")} Show my best picks in chat</button></div></div>`;

  // =============== 1. city x BHK heatmap ===============
  function rHeat() {
    const S = sub(["city", "bhk"]);
    const cells: { c: number; b: number; n: number; m: number | null }[] = [];
    let lo = 1e9, hi = 0;
    for (let c = 0; c < 4; c++) for (let b = 1; b <= 5; b++) {
      const l = S.filter((x) => x.c === c && x.b === b);
      const m = l.length >= 3 ? med(l.map((x) => x.psf)) : null;
      cells.push({ c, b, n: l.length, m });
      if (m) { lo = Math.min(lo, m); hi = Math.max(hi, m); }
    }
    const t = (m: number) => (hi > lo ? (Math.log(m) - Math.log(lo)) / (Math.log(hi) - Math.log(lo)) : 0.5);
    const col = (m: number) => { const a = [227, 245, 236], z = [10, 92, 64]; return `rgb(${a.map((v, i) => Math.round(v + (z[i] - v) * t(m))).join(",")})`; };
    let h = `<div class="legend"><span>Lighter = cheaper per sq.ft</span><span>Darker = pricier</span><span>Small number = flats listed</span></div><div class="hm"><div></div>${[1, 2, 3, 4, 5].map((b) => `<div class="h">${BHK(b)}</div>`).join("")}`;
    for (let c = 0; c < 4; c++) {
      h += `<div class="rh" data-city="${c}"><span class="sw" style="background:${CCOL[c]}"></span>${CITY[c]}</div>`;
      for (let b = 1; b <= 5; b++) {
        const x = cells.find((z) => z.c === c && z.b === b)!;
        const sel = linked() && state.f.city === c && state.f.bhk === b;
        if (!x.m) { h += `<div class="cell empty"><b>–</b><small>${x.n} flats</small></div>`; continue; }
        h += `<div class="cell${sel ? " sel" : ""}" data-c="${c}" data-b="${b}" style="background:${col(x.m)};color:${t(x.m) > 0.45 ? "#fff" : "#0c3d2c"}" title="${CITY[c]} ${BHK(b)}: median ${inr(x.m)}/sq.ft from ${x.n} flats"><b>${kk(x.m)}</b><small>${x.n.toLocaleString()} flats</small></div>`;
      }
    }
    const el = $("b-hm");
    el.innerHTML = h + "</div>";
    el.querySelectorAll<HTMLElement>(".cell[data-c]").forEach((d) => (d.onclick = () => act({ city: +d.dataset.c!, bhk: +d.dataset.b! }, `${CITY[+d.dataset.c!]} · ${BHK(+d.dataset.b!)}`)));
    el.querySelectorAll<HTMLElement>(".rh").forEach((d) => (d.onclick = () => act({ city: +d.dataset.city! }, CITY[+d.dataset.city!])));
    const g = (c: number, b: number) => cells.find((z) => z.c === c && z.b === b)?.m;
    const m1 = g(0, 1), m3 = g(0, 3);
    const mumAll = med(S.filter((x) => x.c === 0).map((x) => x.psf)), palAll = med(S.filter((x) => x.c === 3).map((x) => x.psf));
    const cheapest = cells.filter((z) => z.m).sort((a, b) => a.m! - b.m!)[0];
    setList("how-hm", ["Each <b>row is a city</b>, each <b>column is a flat size</b> (1 BHK to 5+ BHK).", "The big number is the <b>typical price of one square foot</b> for that box (the median, so a few extreme flats don't distort it).", "<b>Darker green = pricier</b> per sq.ft. The small number tells you how many flats it's based on.", "Click a box to see the cheapest, typical and premium flats for it. Click a city name for the whole city."]);
    setList("wow-hm", [
      mumAll && palAll ? `The money for <b>1 sq.ft in Mumbai (${inr(mumAll)})</b> buys about <b>${(mumAll / palAll).toFixed(1)} sq.ft in Palghar</b>.` : null,
      m1 && m3 ? (m3 > m1 ? `In Mumbai a 3 BHK costs <b>${Math.round((m3 / m1 - 1) * 100)}% more per sq.ft</b> than a 1 BHK. Bigger flats sit in newer, premium towers, so you pay more for every sq.ft, not just more sq.ft.` : `Within your limits, Mumbai 3 BHKs cost <b>${Math.round((1 - m3 / m1) * 100)}% less per sq.ft</b> than 1 BHKs. The big flats that fit are in cheaper, farther suburbs.`) : null,
      cheapest ? `The cheapest box on the grid is <b>${CITY[cheapest.c]} ${BHK(cheapest.b)}</b> at ${inr(cheapest.m!)}/sq.ft.` : null,
      "Tip: the same budget can mean a 1 BHK in Mumbai or a 2–3 BHK in Thane or Navi Mumbai. Start here to decide your trade-off."]);
  }

  // =============== 2. budget finder ===============
  let budTimer: ReturnType<typeof setTimeout> | undefined;
  function rBudget() {
    const el = $("b-bud");
    if (!el.dataset.ready) {
      el.innerHTML = `<div class="sl"><label><span class="sn">1</span>${icon("wallet", 14)} Total budget</label><input type="range" id="ins-sBud" min="0" max="${BUDGET.length - 1}" step="1" aria-label="Total budget"><output id="ins-oBud"></output></div>
      <div class="sl"><label><span class="sn">2</span>${icon("size", 14)} Minimum size</label><input type="range" id="ins-sArea" min="0" max="${AREA.length - 1}" step="1" aria-label="Minimum size"><output id="ins-oArea"></output></div>
      <div class="sl"><label><span class="sn">3</span>${icon("ruler", 14)} Max ₹ per sq.ft</label><input type="range" id="ins-sPsf" min="0" max="${PSF.length - 1}" step="1" aria-label="Maximum price per sq.ft"><output id="ins-oPsf"></output></div>
      <div class="bnote" id="ins-bNote"></div><div class="bstat" id="ins-bStat"></div>
      <div class="legend"><span>Each bar = flats near that station within all three limits. Longer bar = more choice.</span></div><div class="blist scroll" id="ins-bList"></div>`;
      el.dataset.ready = "1";
      const on = () => {
        state.bud = +$<HTMLInputElement>("sBud").value; state.areaI = +$<HTMLInputElement>("sArea").value; state.psfI = +$<HTMLInputElement>("sPsf").value;
        if (linked()) {
          const b = BUDGET[state.bud], a = AREA[state.areaI], p = PSF[state.psfI];
          if (b == null) delete state.f.maxP; else state.f.maxP = b;
          if (a == null) delete state.f.minA; else state.f.minA = a;
          if (p == null) delete state.f.maxPsf; else state.f.maxPsf = p;
          clearTimeout(budTimer); rBudget(); budTimer = setTimeout(render, 120);
        } else rBudget();
      };
      ["sBud", "sArea", "sPsf"].forEach((id) => ($(id).oninput = on));
    }
    $<HTMLInputElement>("sBud").value = String(state.bud); $<HTMLInputElement>("sArea").value = String(state.areaI); $<HTMLInputElement>("sPsf").value = String(state.psfI);
    const B = BUDGET[state.bud], A = AREA[state.areaI], P = PSF[state.psfI];
    $("oBud").textContent = B == null ? "Any" : "≤ " + cr(B);
    $("oArea").textContent = A == null ? "Any" : "≥ " + A.toLocaleString() + " sq.ft";
    $("oPsf").textContent = P == null ? "Any" : "≤ " + inr(P);
    const ok = (x: Flat, b = B) => (b == null || x.p <= b) && (A == null || x.a >= A) && (P == null || x.psf <= P);
    const base = sub(["maxP", "minA", "maxPsf", "st", "side"]);
    const fit = base.filter((x) => ok(x));
    const groups = [...by(fit, (x) => x.st)].map(([s, l]) => ({ s, n: l.length, m: med(l.map((x) => x.p)), ma: med(l.map((x) => x.a)), c: l[0].c })).sort((a, b) => b.n - a.n);
    const max = groups.length ? groups[0].n : 1;
    const nextB = B == null ? null : BUDGET[Math.min(state.bud + 2, BUDGET.length - 2)];
    const more = nextB ? base.filter((x) => ok(x, nextB)).length - fit.length : 0;
    const need = B != null && A != null ? (B * 1e7) / A : null;
    $("bNote").innerHTML = need
      ? `${icon("calc", 15)}<span>${cr(B!)} ÷ ${A!.toLocaleString()} sq.ft = you can pay at most <b>${inr(need)}/sq.ft</b>. ${P != null && P < need ? "Your ₹/sq.ft slider is stricter, so it decides." : "Areas priced above this per sq.ft can't give you that size within budget."}</span>`
      : `${icon("info", 15)}<span>Set a budget and a minimum size to see the most you can afford per sq.ft.</span>`;
    const medA = fit.length ? med(fit.map((x) => x.a)) : null;
    $("bStat").innerHTML = `<div class="kpi"><small>Flats that fit</small><b>${fit.length.toLocaleString()}</b></div><div class="kpi"><small>Typical size you get</small><b>${medA ? Math.round(medA).toLocaleString() + " sq.ft" : "–"}</b></div><div class="kpi"><small>Stations with a match</small><b>${groups.length}</b></div>${nextB && more > 0 ? `<div class="kpi"><small>If you stretch to ${cr(nextB)}</small><b>+${more.toLocaleString()} flats</b></div>` : ""}`;
    $("bList").innerHTML = groups.length
      ? groups.map((g) => `<div class="r${linked() && state.f.st === g.s ? " sel" : ""}" data-s="${g.s}" title="Typical ${cr(g.m)} for ${Math.round(g.ma)} sq.ft"><span>${nm(ST[g.s])}</span><div class="track"><div class="fill" style="width:${Math.max(2, (g.n / max) * 100)}%;background:${CCOL[g.c]}"></div></div><span class="n">${g.n}</span></div>`).join("")
      : `<p class="empty">No flats fit. Try raising the budget, lowering the size, or raising ₹/sq.ft.</p>`;
    $("bList").querySelectorAll<HTMLElement>(".r").forEach((r) => (r.onclick = () => {
      const s = +r.dataset.s!, part: Filters = { st: s };
      if (B != null) part.maxP = B;
      if (A != null) part.minA = A;
      if (P != null) part.maxPsf = P;
      act(part, cap(ST[s]) + " within your limits");
    }));
    const top = groups[0], roomy = groups.filter((g) => g.n >= 5).sort((a, b) => b.ma - a.ma)[0];
    setList("how-bud", ["Set the sliders in order: <b>1. total budget</b>, <b>2. the smallest flat you'd accept</b>, <b>3. the most you'd pay per sq.ft</b>.", "The list shows <b>how many flats pass all three near each station</b>. Longer bar = more choice.", `Bar colour shows the city: ${CITY.map((c, i) => `<span class='sw' style='background:${CCOL[i]}'></span> ${c}`).join(", ")}.`, "Click a station to see the best flats there within your limits."]);
    setList("wow-bud", [
      need ? `Simple maths: <b>${cr(B!)}</b> for <b>${A!.toLocaleString()} sq.ft</b> means you can't pay more than <b>${inr(need)}/sq.ft</b>. That one number tells you which areas are realistic.` : null,
      `With these limits you can choose from <b>${fit.length.toLocaleString()}</b> flats, ${base.length ? Math.round((fit.length / base.length) * 100) : 0}% of what's listed.`,
      top ? `<b>${nm(ST[top.s])}</b> gives you the most choice right now (${top.n} flats).` : null,
      roomy && roomy !== top ? `For the <b>most space</b>, look at <b>${nm(ST[roomy.s])}</b>: the typical flat there is ${Math.round(roomy.ma).toLocaleString()} sq.ft within your limits.` : null,
      nextB && more > 0 ? `Stretching to <b>${cr(nextB)}</b> unlocks <b>${more.toLocaleString()} more flats</b>. Small stretches can open whole new stations.` : null]);
  }

  // =============== 3. station map ===============
  let map: Leaflet.Map | null = null, mapLayer: Leaflet.LayerGroup | null = null, fitted = "";
  function rMap() {
    if (!map) {
      $("b-map").innerHTML = `<div class="legend"><span><span class="sw round" style="width:8px;height:8px;background:#9bb"></span> small circle = cheaper</span><span><span class="sw round" style="width:16px;height:16px;background:#9bb"></span> big circle = pricier per sq.ft</span><span id="ins-mapRamp"></span></div><div class="map" id="ins-map"></div>`;
      map = L.map($("map"), { scrollWheelZoom: false }).setView([19.15, 72.95], 10);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap contributors", maxZoom: 17 }).addTo(map);
      map.on("click", () => map!.scrollWheelZoom.enable());
      mapLayer = L.layerGroup().addTo(map);
    }
    mapLayer!.clearLayers();
    const S = sub(["st", "side"]);
    const g = [...by(S, (x) => x.st)].map(([s, l]) => ({ s, n: l.length, m: med(l.map((x) => x.psf)), e: l.filter((x) => x.sd === 1).length, w: l.filter((x) => x.sd === 2).length })).filter((x) => x.n >= 3);
    if (!g.length) return;
    const maxM = Math.max(...g.map((x) => x.m)), ns = g.map((x) => x.n);
    const cuts = [q(ns, 0.2), q(ns, 0.4), q(ns, 0.6), q(ns, 0.8)], ramp = ["#cdeee0", "#8fd6b6", "#45b98a", "#13906a", "#0a5c40"];
    const colOf = (n: number) => ramp[cuts.filter((c) => n > c).length];
    $("mapRamp").innerHTML = "Colour = number of listings: " + ramp.map((c) => `<span class="sw" style="background:${c}"></span>`).join("") + " few → many";
    for (const x of g) {
      const [n, lat, lng] = D.stations[x.s];
      const sel = linked() && state.f.st === x.s;
      const c = L.circleMarker([lat, lng], { radius: 4 + 22 * Math.sqrt(x.m / maxM), color: sel ? "#0c2b22" : "#fff", weight: sel ? 3 : 1.5, fillColor: colOf(x.n), fillOpacity: 0.85 });
      c.bindTooltip(`<b>${nm(n)}</b><br>${inr(x.m)}/sq.ft (median)<br>${x.n} flats${x.e || x.w ? ` · East ${x.e} / West ${x.w}` : ""}`);
      c.on("click", () => act({ st: x.s }, cap(n) + " station"));
      mapLayer!.addLayer(c);
    }
    const key = g.map((x) => x.s).join(",");
    if (key !== fitted) { map!.fitBounds(g.map((x) => [D.stations[x.s][1], D.stations[x.s][2]] as [number, number]), { padding: [30, 30], maxZoom: 13 }); fitted = key; }
    const sorted = [...g].sort((a, b) => b.m - a.m), hiS = sorted[0], loS = sorted[sorted.length - 1], most = [...g].sort((a, b) => b.n - a.n)[0];
    setList("how-map", ["Each circle sits on a <b>railway station</b>.", "<b>Circle size = price</b>: bigger circle, pricier per sq.ft.", "<b>Colour = how many flats are listed</b>: dark green means lots of choice, pale means few listings.", "Look for <b>small dark circles</b>: cheap and plenty to choose from. Click one to see its flats. Click the map once to turn on scroll zoom."]);
    setList("wow-map", [
      hiS && loS && hiS !== loS ? `One sq.ft near <b>${nm(ST[hiS.s])}</b> (${inr(hiS.m)}) costs as much as <b>${(hiS.m / loS.m).toFixed(1)} sq.ft near ${nm(ST[loS.s])}</b>.` : null,
      most ? `<b>${nm(ST[most.s])}</b> has the most listings (${most.n}), so you can negotiate more there.` : null,
      "Prices shrink as you move north and east of South Mumbai, but not evenly. Some stations are cheaper than their neighbours (see the next chart)."]);
  }

  // =============== 4. price along a railway line ===============
  let lineChart: Chart<"line", (number | null)[], string> | null = null;
  function rLine() {
    const el = $("b-line");
    if (!lineChart) {
      el.innerHTML = `<div class="ctrl"><div class="seg" id="ins-lineSeg"><button data-l="western">Western line</button><button data-l="central">Central line</button><button data-l="harbour">Harbour line</button></div><div class="legend inline"><span><span class="sw" style="background:#0f8a63"></span>All</span><span><span class="sw" style="background:#257de0"></span>East</span><span><span class="sw striped"></span>West (dashed)</span></div></div><div class="cw" style="height:320px"><canvas id="ins-cvLine"></canvas></div>`;
      el.querySelectorAll<HTMLElement>("#ins-lineSeg button").forEach((b) => (b.onclick = () => { state.line = b.dataset.l!; rLine(); }));
      lineChart = keep(new Chart<"line", (number | null)[], string>($<HTMLCanvasElement>("cvLine"), {
        type: "line", data: { labels: [], datasets: [] },
        options: {
          onHover: pointer, interaction: { mode: "nearest", intersect: true },
          onClick: onPick((p) => {
            const s = ST.indexOf(D.lines[state.line][p.index]), side = p.datasetIndex;
            act(side ? { st: s, side } : { st: s }, cap(ST[s]) + (side ? " " + SIDE[side] : ""));
          }),
          plugins: { tooltip: { callbacks: { label: (i) => `${i.dataset.label}: ${inr(i.raw as number)}/sq.ft` } } },
          scales: { x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 50, minRotation: 35 } }, y: { grid: { color: GRID }, ticks: { callback: (v) => kk(+v) } } },
        },
      }));
    }
    el.querySelectorAll<HTMLElement>("#ins-lineSeg button").forEach((b) => b.classList.toggle("on", b.dataset.l === state.line));
    const S = sub(["st", "side"]), order = D.lines[state.line];
    const val = (s: string, side?: number) => { const l = S.filter((x) => x.st === ST.indexOf(s) && (!side || x.sd === side)); return l.length >= 3 ? Math.round(med(l.map((x) => x.psf))) : null; };
    const all = order.map((s) => val(s)), e = order.map((s) => val(s, 1)), w = order.map((s) => val(s, 2));
    const selIdx = linked() && state.f.st != null ? order.indexOf(ST[state.f.st]) : -1;
    lineChart.data.labels = order.map(cap);
    lineChart.data.datasets = [
      { label: "All", data: all, borderColor: "#0f8a63", backgroundColor: "#0f8a63", borderWidth: 2.5, pointRadius: order.map((_, i) => (i === selIdx ? 8 : 4)), spanGaps: true, tension: 0.25 },
      { label: "East", data: e, borderColor: "#257de0", backgroundColor: "#257de0", borderWidth: 1.5, pointRadius: 3, spanGaps: true, tension: 0.25 },
      { label: "West", data: w, borderColor: "#f47230", backgroundColor: "#f47230", borderWidth: 1.5, borderDash: [6, 3], pointRadius: 3, spanGaps: true, tension: 0.25 }];
    lineChart.update();
    let jump: { d: number; a: string; b: string } | null = null;
    for (let i = 1; i < order.length; i++) {
      const a = all[i - 1], b = all[i];
      if (a && b) { const d = b / a - 1; if (!jump || d < jump.d) jump = { d, a: order[i - 1], b: order[i] }; }
    }
    const ends = all.map((v, i) => [v, i] as const).filter((x) => x[0]);
    const first = ends[0], last = ends[ends.length - 1];
    setList("how-line", ["Stations are laid out <b>in train order</b>, starting from the town end on the left.", "The line's height is the <b>typical price per sq.ft</b> around each station.", "Green = all flats, <span style='color:#257de0'>blue</span> = East side, <span style='color:#f47230'>orange dashed</span> = West side.", "A sudden <b>dip</b> means a cheaper station right next to a pricier one. Click any point to see its flats."]);
    setList("wow-line", [
      ends.length > 1 ? `From <b>${nm(order[first[1]])}</b> to <b>${nm(order[last[1]])}</b>, price per sq.ft falls by <b>${Math.round((1 - last[0]! / first[0]!) * 100)}%</b>, on the same train line.` : null,
      jump && jump.d < -0.05 ? `Biggest single drop: <b>${nm(jump.a)} → ${nm(jump.b)}</b>, ${Math.round(-jump.d * 100)}% cheaper just one stop away. Same line and nearly the same commute, for a lot less money.` : null,
      "Where the blue and orange lines split far apart, the side of the tracks matters more than the station itself."]);
  }

  // =============== 5. East vs West bars & 6. gap ===============
  type EW = { s: number; all: number; e: number; w: number; ep: number; wp: number; ne: number; nw: number };
  function ewRows(): EW[] {
    const S = sub(["st", "side"]), out: EW[] = [];
    for (const [s, l] of by(S, (x) => x.st)) {
      const e = l.filter((x) => x.sd === 1), w = l.filter((x) => x.sd === 2);
      if (e.length >= 3 && w.length >= 3)
        out.push({ s, all: med(l.map((x) => x.psf)), e: med(e.map((x) => x.psf)), w: med(w.map((x) => x.psf)), ep: med(e.map((x) => x.p)), wp: med(w.map((x) => x.p)), ne: e.length, nw: w.length });
    }
    return out.sort((a, b) => b.all - a.all);
  }
  let ewChart: Chart<"bar", number[], string> | null = null, ewRowsNow: EW[] = [];
  function rEW() {
    const el = $("b-ew");
    if (!ewChart) {
      el.innerHTML = `<div class="ctrl"><div class="seg" id="ins-ewSeg"><button data-m="psf">₹ per sq.ft</button><button data-m="p">Median price</button></div><div class="legend inline"><span><span class="sw" style="background:#257de0"></span>East side</span><span><span class="sw striped"></span>West side</span></div></div><div class="scroll"><div class="cw" id="ins-ewWrap"><canvas id="ins-cvEW"></canvas></div></div>`;
      el.querySelectorAll<HTMLElement>("#ins-ewSeg button").forEach((b) => (b.onclick = () => { state.ewMetric = b.dataset.m!; rEW(); }));
      ewChart = keep(new Chart<"bar", number[], string>($<HTMLCanvasElement>("cvEW"), {
        type: "bar", data: { labels: [], datasets: [] },
        options: {
          indexAxis: "y", onHover: pointer,
          onClick: onPick((p) => { const r = ewRowsNow[p.index], side = p.datasetIndex + 1; act({ st: r.s, side }, `${cap(ST[r.s])} ${SIDE[side]}`); }),
          plugins: { tooltip: { callbacks: { label: (i) => { const r = ewRowsNow[i.dataIndex]; return `${i.dataset.label}: ${state.ewMetric === "psf" ? inr(i.raw as number) + "/sq.ft" : cr(i.raw as number)} (${i.datasetIndex ? r.nw : r.ne} flats)`; } } } },
          scales: { x: { grid: { color: GRID }, ticks: { callback: (v) => (state.ewMetric === "psf" ? kk(+v) : v + " Cr") } }, y: { grid: { display: false }, ticks: { font: { size: 12 } } } },
        },
      }));
    }
    el.querySelectorAll<HTMLElement>("#ins-ewSeg button").forEach((b) => b.classList.toggle("on", b.dataset.m === state.ewMetric));
    const rows = (ewRowsNow = ewRows()), ps = state.ewMetric === "psf";
    $("ewWrap").style.height = Math.max(120, rows.length * 38 + 40) + "px";
    ewChart.data.labels = rows.map((r) => `${cap(ST[r.s])} · ${kk(r.all)}`);
    ewChart.data.datasets = [
      { label: "East", data: rows.map((r) => (ps ? r.e : r.ep)), backgroundColor: rows.map((r) => (linked() && state.f.st === r.s && state.f.side === 1 ? "#0c2b22" : "#257de0")), borderRadius: 4, barThickness: 12 },
      { label: "West", data: rows.map((r) => (ps ? r.w : r.wp)), backgroundColor: rows.map((r) => (linked() && state.f.st === r.s && state.f.side === 2 ? "#0c2b22" : stripe)), borderColor: "#f47230", borderWidth: 1, borderRadius: 4, barThickness: 12 }];
    ewChart.resize(); ewChart.update();
    const save = rows.map((r) => ({ r, s: Math.abs(r.w - r.e) * 650 })).sort((a, b) => b.s - a.s)[0];
    const eCheaper = rows.filter((r) => r.e < r.w).length;
    setList("how-ew", ["One row per station, <b>most expensive at the top</b>. The label shows the whole station area's typical ₹/sq.ft.", "<span style='color:#257de0'><b>Blue</b></span> = East side of the tracks, <span style='color:#f47230'><b>orange striped</b></span> = West side.", "Switch to <b>Median price</b> to see the full flat price. That mostly reflects flat size, so ₹/sq.ft is fairer for comparing.", "Click a bar to see flats on that side only."]);
    setList("wow-ew", [
      save ? `Choosing the cheaper side at <b>${nm(ST[save.r.s])}</b> saves about <b>${cr(save.s / 1e7)}</b> on a typical 650 sq.ft flat. Same station, same train.` : null,
      rows.length ? `East is cheaper at <b>${eCheaper} of ${rows.length}</b> stations. West usually means closer to the sea and older, established neighbourhoods.` : null]);
  }
  let gapChart: Chart<"bar", number[], string> | null = null, gapRows: (EW & { g: number })[] = [];
  function rGap() {
    const el = $("b-gap");
    if (!gapChart) {
      el.innerHTML = `<div class="legend"><span><span class="sw" style="background:#257de0"></span>Left: East costs more</span><span><span class="sw striped"></span>Right: West costs more</span></div><div class="scroll"><div class="cw" id="ins-gapWrap"><canvas id="ins-cvGap"></canvas></div></div>`;
      gapChart = keep(new Chart<"bar", number[], string>($<HTMLCanvasElement>("cvGap"), {
        type: "bar", data: { labels: [], datasets: [] },
        options: {
          indexAxis: "y", onHover: pointer,
          onClick: onPick((p) => { const r = gapRows[p.index], cheap = r.e < r.w ? 1 : 2; act(linked() ? { st: r.s, side: cheap } : { st: r.s }, `${cap(ST[r.s])}, cheaper ${SIDE[cheap]} side`); }),
          plugins: { tooltip: { callbacks: { label: (i) => { const r = gapRows[i.dataIndex]; return `West is ${pct(i.raw as number)} vs East (E ${kk(r.e)}, W ${kk(r.w)})`; } } } },
          scales: { x: { grid: { color: GRID }, ticks: { callback: (v) => pct(+v) } }, y: { grid: { display: false } } },
        },
      }));
    }
    const rows = (gapRows = ewRows().map((r) => ({ ...r, g: (r.w / r.e - 1) * 100 })).sort((a, b) => b.g - a.g));
    $("gapWrap").style.height = Math.max(120, rows.length * 26 + 40) + "px";
    gapChart.data.labels = rows.map((r) => cap(ST[r.s]));
    gapChart.data.datasets = [{ data: rows.map((r) => Math.round(r.g)), backgroundColor: rows.map((r) => (linked() && state.f.st === r.s ? "#0c2b22" : r.g >= 0 ? stripe : "#257de0")), borderColor: rows.map((r) => (r.g >= 0 ? "#f47230" : "#257de0")), borderWidth: 1, borderRadius: 4, barThickness: 14 }];
    gapChart.resize(); gapChart.update();
    const big = rows[0], neg = rows[rows.length - 1], eq = rows.filter((r) => Math.abs(r.g) < 3).map((r) => nm(ST[r.s]));
    setList("how-gap", ["Each bar compares the two sides of one station.", "<b>Bar to the right</b> = West costs more per sq.ft (by that %). <b>Bar to the left</b> = East costs more.", "<b>Short bar</b> = both sides cost about the same, so pick the side you like.", "In Find my home, clicking a bar picks that station's <b>cheaper side</b> for you."]);
    setList("wow-gap", [
      big && big.g > 0 ? `At <b>${nm(ST[big.s])}</b>, West costs <b>${Math.round(big.g)}% more</b> than East. Crossing the bridge can save you lakhs.` : null,
      neg && neg.g < 0 ? `At <b>${nm(ST[neg.s])}</b> it's the other way round: East is ${Math.round(-neg.g)}% pricier.` : null,
      eq.length ? `Almost no difference at: <b>${eq.slice(0, 5).join(", ")}</b>.` : null]);
  }

  // =============== 7. ready vs under construction ===============
  function rUC() {
    const el = $("b-uc");
    const f = linked() ? state.f : {};
    const city = f.city != null ? f.city : state.ucCity;
    const stat = (l: Flat[]) => { const r = l.filter((x) => !x.uc), u = l.filter((x) => x.uc); return { r: r.length >= 5 ? med(r.map((x) => x.psf)) : null, u: u.length >= 5 ? med(u.map((x) => x.psf)) : null, nr: r.length, nu: u.length }; };
    const Sc = sub(["uc", "st", "side", "city", "area"]);
    const cards = [0, 1, 2, 3].map((c) => ({ c, ...stat(Sc.filter((x) => x.c === c)) }));
    const cardH = cards.map((g) => { const d = g.r && g.u ? (g.u / g.r - 1) * 100 : null; return `<div class="ucc${city === g.c ? " sel" : ""}" data-c="${g.c}"><small><span class="sw" style="background:${CCOL[g.c]}"></span>${CITY[g.c]}</small><b class="${d == null ? "" : d > 0 ? "up" : "dn"}">${d == null ? "–" : pct(d)}</b><span>${g.u ? "new " + inr(g.u) : "few new"} vs ready ${g.r ? inr(g.r) : "–"}</span></div>`; }).join("");
    const S = sub(["uc", "st", "side"]).filter((x) => city == null || x.c === city);
    const rows = [...by(S, (x) => x.st)].map(([s, l]) => ({ s, ...stat(l) })).filter((r) => r.r && r.u).map((r) => ({ ...r, r: r.r!, u: r.u!, d: (r.u! / r.r! - 1) * 100 })).sort((a, b) => b.d - a.d);
    const top = Math.ceil(Math.max(20000, ...rows.map((r) => Math.max(r.r, r.u))) / 20000) * 20000;
    const X = (v: number) => (v / top) * 100;
    const ticks: number[] = [];
    for (let v = 0; v <= top; v += 20000) ticks.push(v);
    const grid = ticks.map((v) => `<i style="left:${X(v)}%"></i>`).join("");
    const rowH = rows.map((r) => {
      const a = Math.min(r.r, r.u), b = Math.max(r.r, r.u), sel = linked() && state.f.st === r.s;
      return `<div class="db${sel ? " sel" : ""}"><span class="nm" data-s="${r.s}" title="All flats near ${nm(ST[r.s])}">${nm(ST[r.s])}</span><div class="trk">${grid}<div class="cn" style="left:${X(a)}%;width:${X(b) - X(a)}%"></div><button class="dot r${sel && state.f.uc === 0 ? " on" : ""}" style="left:${X(r.r)}%" data-s="${r.s}" data-u="0" title="Ready: ${inr(r.r)}/sq.ft (${r.nr} flats)" aria-label="Ready flats near ${nm(ST[r.s])}"></button><button class="dot u${sel && state.f.uc === 1 ? " on" : ""}" style="left:${X(r.u)}%" data-s="${r.s}" data-u="1" title="Under construction: ${inr(r.u)}/sq.ft (${r.nu} flats)" aria-label="Under-construction flats near ${nm(ST[r.s])}"></button></div><b class="pd ${r.d > 0 ? "up" : "dn"}">${pct(r.d)}</b></div>`;
    }).join("");
    el.innerHTML = `<div class="uccards">${cardH}</div>
      <div class="ctrl"><div class="seg" id="ins-ucSeg"><button data-c="" class="${city == null ? "on" : ""}">All areas</button>${CITY.map((n, i) => `<button data-c="${i}" class="${city === i ? "on" : ""}">${n}</button>`).join("")}</div></div>
      <div class="legend"><span><span class="sw round" style="background:#257de0"></span>Ready to move</span><span><span class="sw" style="background:#f47230"></span>Under construction</span><span>Right column = new vs ready, % difference</span></div>
      <div class="db axis"><span></span><div class="trk ax">${ticks.map((v) => `<em style="left:${X(v)}%">${v ? kk(v) : "₹0"}</em>`).join("")}</div><span></span></div>
      <div class="scroll dbl">${rowH || "<p class='empty'>Not enough ready and new flats to compare here.</p>"}</div>`;
    const pickCity = (c: number | null) => {
      if (linked()) { if (c == null) clearKey("city"); else act({ city: c }, CITY[c]); }
      else { state.ucCity = c; rUC(); }
    };
    el.querySelectorAll<HTMLElement>(".ucc").forEach((d) => (d.onclick = () => act({ city: +d.dataset.c! }, CITY[+d.dataset.c!])));
    el.querySelectorAll<HTMLElement>("#ins-ucSeg button").forEach((b) => (b.onclick = () => pickCity(b.dataset.c === "" ? null : +b.dataset.c!)));
    el.querySelectorAll<HTMLElement>(".dot").forEach((d) => (d.onclick = () => { const s = +d.dataset.s!, u = +d.dataset.u!; act({ st: s, uc: u }, cap(ST[s]) + " · " + (u ? "under construction" : "ready to move")); }));
    el.querySelectorAll<HTMLElement>(".nm").forEach((d) => (d.onclick = () => act({ st: +d.dataset.s! }, cap(ST[+d.dataset.s!]))));
    const prem = rows[0], cheapNew = rows.filter((r) => r.d < 0);
    const bigCity = cards.filter((g) => g.r && g.u).sort((a, b) => b.u! / b.r! - a.u! / a.r!)[0];
    setList("how-uc", ["The <b>four cards</b> on top give the city-wide answer: <b>+17%</b> means a new (under-construction) flat costs 17% more per sq.ft than a ready one.",
      "Below, each row is a <b>station</b>. The <span style='color:#257de0'><b>blue dot</b></span> is the typical ₹/sq.ft for ready flats, the <span style='color:#f47230'><b>orange square</b></span> for under-construction flats.",
      "The <b>longer the line between them</b>, the bigger the gap. Rows at the top have the biggest new-flat premium; rows at the bottom (in green) are where new is actually cheaper.",
      "Click a card or tab to focus on one city. Click a <b>dot</b> to see ready or new flats at that station, or a <b>station name</b> for all of them."]);
    setList("wow-uc", [
      prem && prem.d > 0 ? `At <b>${nm(ST[prem.s])}</b>, new flats cost <b>${Math.round(prem.d)}% more</b>. On a 650 sq.ft flat that's about <b>${cr(((prem.u - prem.r) * 650) / 1e7)} extra</b> just for being brand new.` : null,
      cheapNew.length ? `Hidden bargain: at <b>${cheapNew.slice(-3).map((r) => nm(ST[r.s])).join(", ")}</b> new construction is <b>cheaper</b> than ready flats. Builders there price low to sell early, so you get a new building for less (but you wait).` : "Nowhere in this selection is new construction cheaper than ready. You pay extra for 'new' everywhere here.",
      bigCity ? `City-wide, the biggest new-flat premium is in <b>${CITY[bigCity.c]}</b> (${pct((bigCity.u! / bigCity.r! - 1) * 100)}). Mumbai is different: older ready buildings sit in prime spots, so 'new' isn't always pricier there.` : null,
      "Tip: a ready flat starts saving your rent (or earning rent) from day one. If new is only 5–10% cheaper but 3 years away, the ready flat may still win."]);
  }

  // =============== 8. price spread per locality ===============
  function rSpread() {
    const S = sub(["area", "st", "side"]);
    const rows = [...by(S, (x) => x.ar)]
      .map(([a, l]) => { const v = l.map((x) => x.psf); return { a, n: l.length, p10: q(v, 0.1), p25: q(v, 0.25), p50: q(v, 0.5), p75: q(v, 0.75), p90: q(v, 0.9), c: l[0].c }; })
      .filter((r) => r.n >= 8 && D.areas[r.a]).sort((a, b) => b.n - a.n).slice(0, 30).sort((a, b) => b.p50 - a.p50);
    const el = $("b-sp");
    if (!rows.length) { el.innerHTML = "<p class='empty'>Not enough flats for this filter.</p>"; ["how-sp", "wow-sp"].forEach((id) => setList(id, [])); return; }
    const lo = Math.min(...rows.map((r) => r.p10)), hi = Math.max(...rows.map((r) => r.p90));
    const X = (v: number) => (((v - lo) / (hi - lo || 1)) * 96 + 2).toFixed(2);
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => kk(lo + (hi - lo) * t));
    el.innerHTML = `<div class="legend"><span><svg width="60" height="14"><line x1="2" x2="58" y1="7" y2="7" stroke="#888" stroke-width="1.5"/><rect x="18" y="2" width="24" height="10" rx="2" fill="#cfe0f7" stroke="#257de0"/><line x1="30" x2="30" y1="1" y2="13" stroke="#0c2b22" stroke-width="2.5"/></svg>line = cheap end to pricey end (10%–90%), box = middle half, dark tick = typical</span></div>
      <div class="axis"><span></span><div>${ticks.map((t) => `<span>${t}</span>`).join("")}</div></div>
      <div class="sp scroll">${rows.map((r) => `<div class="r${linked() && state.f.area === r.a ? " sel" : ""}" data-a="${r.a}" title="${nm(D.areas[r.a])}: 10% ${inr(r.p10)}, 25% ${inr(r.p25)}, median ${inr(r.p50)}, 75% ${inr(r.p75)}, 90% ${inr(r.p90)} · ${r.n} flats"><span>${nm(D.areas[r.a])} <small>${r.n}</small></span>
      <svg viewBox="0 0 100 22" preserveAspectRatio="none"><line x1="${X(r.p10)}" x2="${X(r.p90)}" y1="11" y2="11" stroke="#9aa8a1" stroke-width="1.2" vector-effect="non-scaling-stroke"/><line x1="${X(r.p10)}" x2="${X(r.p10)}" y1="6" y2="16" stroke="#9aa8a1" vector-effect="non-scaling-stroke"/><line x1="${X(r.p90)}" x2="${X(r.p90)}" y1="6" y2="16" stroke="#9aa8a1" vector-effect="non-scaling-stroke"/><rect x="${X(r.p25)}" y="4" width="${(+X(r.p75) - +X(r.p25)).toFixed(2)}" height="14" rx="1" fill="${CCOL[r.c]}33" stroke="${CCOL[r.c]}" vector-effect="non-scaling-stroke"/><line x1="${X(r.p50)}" x2="${X(r.p50)}" y1="2" y2="20" stroke="#0c2b22" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg></div>`).join("")}</div>`;
    el.querySelectorAll<HTMLElement>(".sp .r").forEach((r) => (r.onclick = () => act({ area: +r.dataset.a! }, cap(D.areas[+r.dataset.a!]))));
    const most = <T,>(l: T[], f: (x: T) => number) => [...l].sort((a, b) => f(b) - f(a))[0];
    const rTail = most(rows, (r) => (r.p90 - r.p75) / r.p50), lTail = most(rows, (r) => (r.p25 - r.p10) / r.p50);
    const narrow = most(rows, (r) => -(r.p75 - r.p25) / r.p50), wide = most(rows, (r) => (r.p90 - r.p10) / r.p50);
    setList("how-sp", ["Each row is a <b>locality</b>. Rows are sorted from most to least expensive.", "The <b>dark tick</b> is the typical price per sq.ft (median).", "The <b>box</b> holds the middle half of flats: what most people actually pay.", "The <b>thin line (whisker)</b> runs from the cheap end to the pricey end, skipping the extreme 10% on each side. Click a row to see that locality's flats."]);
    setList("wow-sp", [
      `A <b>long whisker on the right</b> means a few flats sold for much more than the rest, usually new luxury towers. Biggest example: <b>${nm(D.areas[rTail.a])}</b> (top flats reach ${inr(rTail.p90)}/sq.ft vs a typical ${inr(rTail.p50)}).`,
      `A <b>long whisker on the left</b> means some flats go much cheaper than usual: older buildings, resale or motivated sellers. That's where bargains hide. Best example: <b>${nm(D.areas[lTail.a])}</b> (cheap end ${inr(lTail.p10)} vs typical ${inr(lTail.p50)}).`,
      `<b>Short box = predictable prices.</b> ${nm(D.areas[narrow.a])} has the tightest box, so a quote far above ${inr(narrow.p75)}/sq.ft there is a red flag.`,
      `<b>Wide spread = negotiate harder.</b> In ${nm(D.areas[wide.a])}, the pricey end is ${(wide.p90 / wide.p10).toFixed(1)}× the cheap end. The "average" there hides very different buildings.`]);
  }

  // =============== 9. rent yield ===============
  type RY = { s: number; n: number; c: number; y: number; rent: number };
  let ryChart: Chart<"bar", number[], string> | null = null, ryRows: RY[] = [], ryRef: number | null = null;
  const refLine: Plugin<"bar"> = {
    id: "ref",
    afterDatasetsDraw(c) {
      if (ryRef == null) return;
      const x = c.scales.x.getPixelForValue(ryRef), a = c.chartArea, g = c.ctx;
      g.save(); g.setLineDash([6, 4]); g.strokeStyle = "#5b6b64"; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, a.top); g.lineTo(x, a.bottom); g.stroke(); g.restore();
    },
  };
  function rRY() {
    const el = $("b-ry");
    if (!ryChart) {
      el.innerHTML = `<div class="legend"><span>Yearly rent as % of the flat's price. Bar colour = city.</span><span><svg width="26" height="10"><line x1="0" x2="26" y1="5" y2="5" stroke="#5b6b64" stroke-width="1.5" stroke-dasharray="6 4"/></svg> all-station median</span></div><div class="scroll"><div class="cw" id="ins-ryWrap"><canvas id="ins-cvRY"></canvas></div></div>`;
      ryChart = keep(new Chart<"bar", number[], string>($<HTMLCanvasElement>("cvRY"), {
        type: "bar", data: { labels: [], datasets: [] },
        options: {
          indexAxis: "y", onHover: pointer,
          onClick: onPick((p) => { const r = ryRows[p.index]; act({ st: r.s }, cap(ST[r.s]) + " (rent yield " + r.y.toFixed(1) + "%)"); }),
          plugins: { tooltip: { callbacks: { label: (i) => { const r = ryRows[i.dataIndex]; return `${(i.raw as number).toFixed(2)}% a year · ~${inr(r.rent)}/month rent · payback ${Math.round(100 / r.y)} yrs`; } } } },
          scales: { x: { grid: { color: GRID }, ticks: { callback: (v) => v + "%" } }, y: { grid: { display: false } } },
        },
        plugins: [refLine],
      }));
    }
    const S = sub(["st", "side"]).filter((x) => x.rent);
    const rows = (ryRows = [...by(S, (x) => x.st)].map(([s, l]) => ({ s, n: l.length, c: l[0].c, y: med(l.map((x) => ((x.rent! * 12 * x.a) / (x.p * 1e7)) * 100)), rent: med(l.map((x) => x.rent! * x.a)) })).filter((r) => r.n >= 3).sort((a, b) => b.y - a.y));
    ryRef = rows.length ? med(rows.map((r) => r.y)) : null;
    $("ryWrap").style.height = Math.max(120, rows.length * 24 + 40) + "px";
    ryChart.data.labels = rows.map((r) => cap(ST[r.s]));
    ryChart.data.datasets = [{ data: rows.map((r) => +r.y.toFixed(2)), backgroundColor: rows.map((r) => (linked() && state.f.st === r.s ? "#0c2b22" : CCOL[r.c])), borderRadius: 4, barThickness: 13 }];
    ryChart.resize(); ryChart.update();
    const top = rows[0], bot = rows[rows.length - 1];
    setList("how-ry", ["<b>Rent yield</b> = one year's rent ÷ the flat's price. A 3% yield means <b>₹3 of rent a year for every ₹100</b> you paid.", "Longer bar = renting out pays better there.", "The dashed line is the middle value across all stations: bars beyond it beat the typical station.", "Rent is estimated from each locality's rent range, so treat it as a guide, not a quote."]);
    setList("wow-ry", [
      top ? `<b>${nm(ST[top.s])}</b> pays the best: <b>${top.y.toFixed(1)}%</b> a year. The flat would pay for itself in rent in about <b>${Math.round(100 / top.y)} years</b>.` : null,
      bot && top && bot !== top ? `At <b>${nm(ST[bot.s])}</b> it's only ${bot.y.toFixed(1)}%: ${Math.round(100 / bot.y)} years to pay back. Expensive areas rent for less relative to their price.` : null,
      "Mumbai yields are low compared with a bank fixed deposit. People buy there for price growth and lifestyle, not rent. Cheaper suburbs often give the best rent per rupee."]);
  }

  // =============== 10. size vs price ===============
  let scChart: Chart<"scatter"> | null = null, scSets: Flat[][] = [];
  function rSC() {
    const el = $("b-sc");
    if (!scChart) {
      el.innerHTML = `<div class="ctrl"><span>Flat size</span><div class="seg" id="ins-scBhk"></div><span class="gap">Colour by</span><div class="seg" id="ins-scSeg"><button data-c="city">City</button><button data-c="value">Good value vs pricier</button></div></div>
        <div class="ctrl" id="ins-scCities"></div><div class="legend" id="ins-scLeg"></div><div class="cw" style="height:440px"><canvas id="ins-cvSC"></canvas></div><div id="ins-deal"></div>`;
      el.querySelectorAll<HTMLElement>("#ins-scSeg button").forEach((b) => (b.onclick = () => { state.scColor = b.dataset.c!; rSC(); }));
      const yTicks = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50];
      const opts: ChartOptions<"scatter"> = {
        onHover: pointer, layout: { padding: 6 },
        onClick: onPick((p) => { const x = scSets[p.datasetIndex]?.[p.index]; if (!x) return; if (linked()) ask(M.askFlat(x)); else confirmAsk(flatInfo(x), () => ask(M.askFlat(x))); }),
        plugins: {
          tooltip: {
            filter: (i) => !!scSets[i.datasetIndex],
            callbacks: {
              title: (i) => { const x = scSets[i[0].datasetIndex][i[0].dataIndex]; return cap(x.pj || D.areas[x.ar]); },
              label: (i) => { const x = scSets[i.datasetIndex][i.dataIndex]; return `${CITY[x.c]} · ${BHK(x.b)}, ${x.a} sq.ft, ${cr(x.p)} · ${inr(x.psf)}/sq.ft`; },
              footer: () => "Click to ask the Copilot about it",
            },
          },
        },
        scales: {
          x: { type: "logarithmic", min: 200, max: 5000, title: { display: true, text: "Size (sq.ft)" }, grid: { color: GRID }, ticks: { callback: (v) => ([200, 300, 500, 1000, 2000, 5000].includes(+v) ? (+v).toLocaleString() : "") } },
          y: { type: "logarithmic", title: { display: true, text: "Price" }, grid: { color: GRID }, ticks: { callback: (v) => { const n = +(+v).toFixed(2); return yTicks.includes(n) ? (n < 1 ? Math.round(n * 100) + " L" : n + " Cr") : ""; } } },
        },
      };
      scChart = keep(new Chart<"scatter">($<HTMLCanvasElement>("cvSC"), { type: "scatter", data: { datasets: [] }, options: opts }));
    }
    // BHK picker: in Find my home it filters everything, in Explore only this chart
    const curB = linked() ? (state.f.bhk ?? null) : state.scBhk;
    const bh = $("scBhk");
    bh.innerHTML = [null, 1, 2, 3, 4, 5].map((b) => `<button data-b="${b ?? ""}" class="${curB === b ? "on" : ""}">${b == null ? "All" : BHK(b)}</button>`).join("");
    bh.querySelectorAll<HTMLElement>("button").forEach((btn) => (btn.onclick = () => {
      const b = btn.dataset.b === "" ? null : +btn.dataset.b!;
      if (linked()) { if (b == null) clearKey("bhk"); else act({ bhk: b }, BHK(b)); }
      else { state.scBhk = b; rSC(); }
    }));
    el.querySelectorAll<HTMLElement>("#ins-scSeg button").forEach((b) => b.classList.toggle("on", b.dataset.c === state.scColor));
    const All = sub([]).filter((x) => x.a >= 200 && x.a <= 5000 && (linked() || curB == null || x.b === curB));
    const present = [0, 1, 2, 3].filter((c) => All.some((x) => x.c === c));
    $("scCities").innerHTML = `<span>Cities</span>` + present.map((c) => `<button class="cchip${state.scHide.includes(c) ? " off" : ""}" data-c="${c}" aria-pressed="${!state.scHide.includes(c)}">${shapeSVG(c, CCOL[c])}${CITY[c]}</button>`).join("") + (present.length > 1 ? `<span class="muted">Click a city to hide or show it</span>` : "");
    $("scCities").querySelectorAll<HTMLElement>(".cchip").forEach((b) => (b.onclick = () => {
      const c = +b.dataset.c!;
      state.scHide = state.scHide.includes(c) ? state.scHide.filter((z) => z !== c) : [...state.scHide, c];
      if (present.every((z) => state.scHide.includes(z))) state.scHide = [];
      rSC();
    }));
    const S = All.filter((x) => !state.scHide.includes(x.c));
    if (S.length < 5) { scSets = []; scChart.data.datasets = []; scChart.update(); $("deal").innerHTML = ""; $("scLeg").innerHTML = ""; return; }
    // one "usual price" line per city
    const all = logFit(S);
    const fits: Record<number, ReturnType<typeof logFit> & { lo: number; hi: number }> = {};
    for (const c of present) {
      const l = S.filter((x) => x.c === c);
      if (l.length >= 8) fits[c] = { ...logFit(l), lo: q(l.map((x) => x.a), 0.01), hi: q(l.map((x) => x.a), 0.99) };
    }
    const exp = (x: Flat) => (fits[x.c] || all).f(x.a);
    const below = S.filter((x) => x.p < exp(x)), above = S.filter((x) => x.p >= exp(x));
    const step = Math.max(1, Math.ceil(S.length / 2500)), shown = S.filter((_, i) => i % step === 0);
    const sets = state.scColor === "value"
      ? [{ l: "Good value (below its city line)", c: "#0f8a63", pts: shown.filter((x) => x.p < exp(x)), sh: 0 }, { l: "Pricier for its size (above)", c: "#e0803c", pts: shown.filter((x) => x.p >= exp(x)), sh: 1 }]
      : present.map((i) => ({ l: CITY[i], c: CCOL[i], pts: shown.filter((x) => x.c === i), sh: i })).filter((s) => s.pts.length);
    $("scLeg").innerHTML = (state.scColor === "value" ? sets.map((s) => `<span>${shapeSVG(s.sh, s.c)}${s.l}</span>`).join("") : "")
      + Object.keys(fits).map((c) => `<span><svg width="28" height="10"><line x1="0" x2="28" y1="5" y2="5" stroke="${CCOL[+c]}" stroke-width="2.2" stroke-dasharray="${DASH[+c].join(" ")}"/></svg>usual price in ${CITY[+c]}</span>`).join("");
    const ys = S.map((x) => x.p);
    scChart.options.scales!.y!.min = Math.max(0.05, q(ys, 0.002) * 0.8);
    scChart.options.scales!.y!.max = q(ys, 0.998) * 1.25;
    const lines = Object.entries(fits).map(([c, ft]) => {
      const d: { x: number; y: number }[] = [];
      for (let ar = Math.max(200, ft.lo * 0.9); ar <= Math.min(5000, ft.hi * 1.1); ar *= 1.08) d.push({ x: ar, y: ft.f(ar) });
      return { type: "line" as const, label: "usual " + CITY[+c], data: d, borderColor: CCOL[+c], borderWidth: 2.4, borderDash: DASH[+c], pointRadius: 0, pointHitRadius: 0 };
    });
    scSets = sets.map((s) => s.pts);
    scChart.data.datasets = [
      ...sets.map((s) => ({ label: s.l, data: s.pts.map((x) => ({ x: x.a, y: x.p })), backgroundColor: s.c + "88", borderColor: s.c, borderWidth: 1, pointStyle: SHAPE[s.sh], pointRadius: shown.length > 1500 ? 3 : 4.5, pointHoverRadius: 8 })),
      ...(lines as unknown as Chart<"scatter">["data"]["datasets"]),
    ];
    scChart.update();
    // "pay less, get more space": same station (or locality), believable listings only
    let best: { A: Flat; B: Flat; gain: number } | null = null;
    const ok = (x: Flat) => { const m = M.areaMed.get(x.ar); return x.a >= 350 && M.sane(x) && !!m && x.psf >= 0.6 * m && x.psf <= 1.6 * m; };
    for (const [, l] of by(S.filter(ok), (x) => (x.st >= 0 ? "s" + x.st : "a" + x.ar))) {
      const ab = l.filter((x) => x.p >= exp(x) * 1.1), be = l.filter((x) => x.p <= exp(x) * 0.9);
      for (const A of ab) for (const B of be) {
        if (B.p > A.p || B.p < A.p * 0.6 || B.a < A.a * 1.15 || B.a > A.a * 1.8 || B.b < A.b) continue;
        const gain = (B.a - A.a) / A.a + (A.p - B.p) / A.p;
        if (!best || gain > best.gain) best = { A, B, gain };
      }
    }
    const dealEl = $("deal");
    if (best) {
      const { A, B } = best;
      const side = (x: Flat, good: boolean) => `<div class="d"><span class="tag ${good ? "good" : "bad"}">${good ? "Below the line" : "Above the line"}</span><br><b>${cr(x.p)}</b> · ${x.a} sq.ft<br>${BHK(x.b)} · ${nm(x.pj || D.areas[x.ar])}<br>${inr(x.psf)}/sq.ft</div>`;
      dealEl.innerHTML = `<div class="deal">${side(A, false)}<div class="vs">pay less,<br>get ${Math.round((B.a / A.a - 1) * 100)}% more space →</div>${side(B, true)}</div><div class="dealbtn"><button class="ghost" id="ins-dealBtn">${icon("chat", 14)} Compare these two in chat</button></div>`;
      $("dealBtn").onclick = () => ask(M.askCompare(B, A));
    } else dealEl.innerHTML = "";
    const pb = med(below.map((x) => x.psf)), pa = med(above.map((x) => x.psf));
    const fc = Object.entries(fits).map(([c, ft]) => ({ c: +c, v: ft.f(650) })).sort((a, b) => b.v - a.v);
    setList("how-sc", ["Each <b>dot is one flat</b>: further right = bigger, higher up = pricier. Shape and colour show the city.",
      "Each <b>coloured line</b> is the <b>usual price for each size in that city</b>. A higher line = a pricier city for the same size.",
      "A dot <b>below its city's line</b> costs less than usual for its size (good value). A dot <b>above</b> costs more.",
      "Use the <b>BHK buttons</b> to compare like with like, and click a city to hide or show it. Both axes grow in steps (200 → 500 → 1,000 sq.ft). Click any dot to ask the Copilot about that flat."]);
    setList("wow-sc", [
      fc.length > 1 ? `Same 650 sq.ft flat, different city: usually <b>${fc.map((z) => `${cr(z.v)} in ${CITY[z.c]}`).join(", ")}</b>. The ${CITY[fc[0].c]} line sits <b>${(fc[0].v / fc[fc.length - 1].v).toFixed(1)}×</b> above ${CITY[fc[fc.length - 1].c]}.` : fc[0] ? `A typical 650 sq.ft flat here costs about <b>${cr(fc[0].v)}</b>.` : null,
      below.length && above.length ? `<b>${Math.round((below.length / S.length) * 100)}%</b> of these flats sit below their city's line. Their typical price per sq.ft is <b>${inr(pb)}</b>, against <b>${inr(pa)}</b> above, a <b>${Math.round((1 - pb / pa) * 100)}% discount</b> in the same market.` : null,
      best ? `Try this: <b>pay less but get more space</b>. In the box below, a ${best.B.a} sq.ft flat costs ${cr(best.B.p)} while a smaller ${best.A.a} sq.ft one asks ${cr(best.A.p)}. Always check dots below the line before buying above it.` : "Before buying a flat above the line, look for a dot below the line further to the right: more space for similar money.",
      `Double the size and the price grows about <b>${Math.pow(2, all.b).toFixed(1)}×</b>. ${all.b > 1 ? "Bigger flats cost more per sq.ft, so two smaller flats can beat one large one." : "Bigger flats get cheaper per sq.ft, so sizing up is good value."}`]);
  }

  // ---------- mode, bar, shortlist ----------
  function chipsHTML() {
    const ks = FKEYS.filter((k) => state.f[k] != null);
    return ks.length
      ? ks.map((k) => `<span class="chip">${esc(M.chip(k, state.f[k]!))}<button data-k="${k}" aria-label="Remove ${esc(M.chip(k, state.f[k]!))}">${icon("x", 13)}</button></span>`).join("")
      : `<span class="chip none">No filters yet. Start with chart 1.</span>`;
  }
  function rChrome() {
    const n = linked() ? F.filter((x) => match(x, state.f)).length : F.length;
    $("bar").hidden = !linked();
    $("barCount").textContent = n.toLocaleString();
    $("barChips").innerHTML = chipsHTML();
    $("finishChips").innerHTML = linked() ? chipsHTML() : "";
    $("finishTxt").innerHTML = linked()
      ? `<b>${n.toLocaleString()}</b> flats match everything you picked. The Copilot will show the 3 cheapest, 3 typical and 3 premium ones.`
      : `Switch to <b>Find my home</b> at the top. Each click then narrows every chart, and this button shows the best flats for you.`;
    root.querySelectorAll<HTMLElement>(".chips button[data-k]").forEach((b) => (b.onclick = () => clearKey(b.dataset.k as FKey)));
    root.querySelectorAll<HTMLElement>(".mode button").forEach((b) => { const on = b.dataset.mode === state.mode; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
    root.querySelectorAll<HTMLElement>("#ins-rank button").forEach((b) => b.classList.toggle("on", b.dataset.r === state.rankBy));
    $("modeNote").innerHTML = linked()
      ? `${icon("route", 18)}<span><b>Find my home:</b> work down the page. Each click narrows <b>all</b> charts (for example, Mumbai · 1 BHK in chart 1), and your picks collect in the bar at the bottom.</span>`
      : `${icon("compass", 18)}<span><b>Explore:</b> every chart shows the whole market. Click any box, bar, circle or dot and the Copilot shows its cheapest, typical and premium flats.</span>`;
    root.querySelectorAll<HTMLElement>(".hintTxt").forEach((h, i) => (h.textContent = CHARTS[i].hint + (linked() ? " to filter everything" : " to ask the Copilot")));
  }
  const showPicks = () => askFor(F.filter((x) => match(x, linked() ? state.f : {})), linked() ? state.f : {});
  $("barBtn").onclick = showPicks;
  $("finishBtn").onclick = () => { if (!linked()) { setMode("find"); root.scrollIntoView({ behavior: "smooth" }); } else showPicks(); };
  $("reset").onclick = () => { state.f = {}; state.bud = BUDGET.length - 1; state.psfI = PSF.length - 1; state.areaI = 0; render(); };
  root.querySelectorAll<HTMLElement>("#ins-rank button").forEach((b) => (b.onclick = () => { state.rankBy = b.dataset.r as "price" | "psf"; rChrome(); }));
  function setMode(m: "explore" | "find") {
    state.mode = m;
    if (m === "find") {
      const b = BUDGET[state.bud], p = PSF[state.psfI], a = AREA[state.areaI];
      if (b != null) state.f.maxP = b;
      if (p != null) state.f.maxPsf = p;
      if (a != null) state.f.minA = a;
    }
    render();
  }
  root.querySelectorAll<HTMLElement>(".mode button").forEach((b) => (b.onclick = () => setMode(b.dataset.mode as "explore" | "find")));

  function render() { rChrome(); rHeat(); rBudget(); rMap(); rLine(); rEW(); rGap(); rUC(); rSpread(); rRY(); rSC(); }
  render();

  return () => {
    clearTimeout(budTimer);
    closeAsk();
    document.removeEventListener("pointerdown", track, true);
    document.removeEventListener("keydown", onKey);
    charts.forEach((c) => c.destroy());
    map?.remove();
    root.innerHTML = "";
  };
}
