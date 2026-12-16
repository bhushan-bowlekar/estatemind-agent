// ===============================
// lib/insights.ts
// ===============================
// Data, filters and number helpers for the Market insights page.
//
// public/insights/flats.json is built by scripts/build_insights_data.py (11.8k flats).
// Every chart is computed in the browser from it, so the charts can filter each other
// instantly and cost the backend nothing. A click turns into a chat question that
// carries the ids of the flats it picked (the agent's show_flats tool shows them).
// ===============================

export type RawData = {
  stations: [string, number, number][];
  lines: Record<string, string[]>;
  areas: string[];
  projects: string[];
  flats: (string | number | null)[][];
};

/** One flat: c city 0-3, b BHK (5 = 5+), p price Cr, a sqft, st station (-1 none),
 *  sd side 0 / 1 East / 2 West, ar locality index, uc under construction 0/1, rent Rs/sqft/month. */
export type Flat = {
  id: string; c: number; b: number; p: number; a: number; psf: number; st: number;
  sd: number; ar: number; uc: number; rent: number | null; pj: string;
};

export const FKEYS = ["city", "bhk", "maxP", "minA", "maxPsf", "st", "side", "area", "uc"] as const;
export type FKey = (typeof FKEYS)[number];
export type Filters = Partial<Record<FKey, number>>;

export const CITY = ["Mumbai", "Thane", "Navi Mumbai", "Palghar"];
export const CCOL = ["#257de0", "#f47230", "#00b894", "#f2a600"];
export const SIDE = ["", "East", "West"];
export const BUDGET: (number | null)[] = [0.25, 0.3, 0.4, 0.5, 0.6, 0.75, 0.9, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4, 5, 6, 8, 10, null];
export const AREA: (number | null)[] = [null, 300, 400, 500, 600, 750, 900, 1000, 1200, 1500, 2000, 2500];
export const PSF: (number | null)[] = [5000, 7500, 10000, 12500, 15000, 17500, 20000, 22500, 25000, 30000, 35000, 40000, 50000, 60000, null];

export function toFlats(d: RawData): Flat[] {
  return d.flats.map((r) => ({
    id: "cardid" + r[0], c: r[1] as number, b: r[2] as number, p: r[3] as number, a: r[4] as number,
    psf: r[5] as number, st: r[6] as number, sd: r[7] as number, ar: r[8] as number, uc: r[9] as number,
    rent: r[10] as number | null, pj: d.projects[r[11] as number],
  }));
}

// ---------- formatting ----------
export const cap = (s: string | undefined | null) => (s || "").replace(/\b\w/g, (c) => c.toUpperCase());
export const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** Title-cased and HTML-escaped (names come from scraped listings). */
export const nm = (s: string | undefined | null) => esc(cap(s));
export const cr = (v: number) => (v >= 1 ? "₹" + +v.toFixed(2) + " Cr" : "₹" + Math.round(v * 100) + " L");
export const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
export const kk = (n: number) => "₹" + (n / 1000).toFixed(n < 10000 ? 1 : 0) + "k";
export const pct = (n: number) => (n > 0 ? "+" : "") + Math.round(n) + "%";
export const BHK = (b: number) => (b >= 5 ? "5+ BHK" : b + " BHK");

// ---------- stats ----------
export function q(arr: number[], p: number): number {
  if (!arr.length) return NaN;
  const s = [...arr].sort((a, b) => a - b);
  const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}
export const med = (a: number[]) => q(a, 0.5);

/** Group by key; null / negative keys (e.g. no station) are left out. */
export function by<K extends string | number>(arr: Flat[], key: (x: Flat) => K | null): Map<K, Flat[]> {
  const m = new Map<K, Flat[]>();
  for (const x of arr) {
    const k = key(x);
    if (k === null || (typeof k === "number" && k < 0)) continue;
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(x);
  }
  return m;
}

/** Log-log line through (area, price): the "usual price" for each size. */
export function logFit(L: Flat[]) {
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const x of L) {
    const a = Math.log(x.a), p = Math.log(x.p);
    sx += a; sy += p; sxx += a * a; sxy += a * p;
  }
  const n = L.length, b = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), a0 = (sy - b * sx) / n;
  return { a0, b, f: (ar: number) => Math.exp(a0 + b * Math.log(ar)) };
}

// ---------- filters ----------
export function match(x: Flat, f: Filters, except: FKey[] = []): boolean {
  const skip = (k: FKey) => except.includes(k) || f[k] === undefined || f[k] === null;
  if (!skip("city") && x.c !== f.city) return false;
  if (!skip("bhk") && x.b !== f.bhk) return false;
  if (!skip("maxP") && x.p > f.maxP!) return false;
  if (!skip("minA") && x.a < f.minA!) return false;
  if (!skip("maxPsf") && x.psf > f.maxPsf!) return false;
  if (!skip("st") && x.st !== f.st) return false;
  if (!skip("side") && x.sd !== f.side) return false;
  if (!skip("area") && x.ar !== f.area) return false;
  if (!skip("uc") && x.uc !== f.uc) return false;
  return true;
}

export class Market {
  flats: Flat[];
  stations: string[];
  areaMed = new Map<number, number>();
  cityMed: number[];

  constructor(public data: RawData) {
    this.flats = toFlats(data);
    this.stations = data.stations.map((s) => s[0]);
    for (const [a, l] of by(this.flats, (x) => x.ar)) this.areaMed.set(a, med(l.map((x) => x.psf)));
    this.cityMed = [0, 1, 2, 3].map((c) => med(this.flats.filter((x) => x.c === c).map((x) => x.psf)));
  }

  /** "2 BHK, in Thane, near Kalwa station, under ₹1.5 Cr" */
  label(f: Filters): string {
    const p: string[] = [];
    if (f.bhk != null) p.push(BHK(f.bhk));
    if (f.city != null) p.push("in " + CITY[f.city]);
    if (f.st != null) p.push("near " + cap(this.stations[f.st]) + (f.side ? " " + SIDE[f.side] : "") + " station");
    else if (f.side) p.push(SIDE[f.side] + " side");
    if (f.area != null) p.push("in " + cap(this.data.areas[f.area]));
    if (f.uc != null) p.push(f.uc ? "under construction" : "ready to move");
    if (f.maxP != null) p.push("under " + cr(f.maxP));
    if (f.minA != null) p.push("at least " + f.minA.toLocaleString() + " sqft");
    if (f.maxPsf != null) p.push("under " + inr(f.maxPsf) + "/sqft");
    return p.join(", ") || "all flats";
  }

  chip(key: FKey, v: number): string {
    switch (key) {
      case "city": return CITY[v];
      case "bhk": return BHK(v);
      case "maxP": return "≤ " + cr(v);
      case "minA": return "≥ " + v.toLocaleString() + " sq.ft";
      case "maxPsf": return "≤ " + kk(v) + "/sq.ft";
      case "st": return cap(this.stations[v]) + " stn";
      case "side": return SIDE[v] + " side";
      case "area": return cap(this.data.areas[v]);
      case "uc": return v ? "Under construction" : "Ready to move";
    }
  }

  /** Leaves out listings whose Rs/sqft is far from their city and locality (data errors). */
  sane = (x: Flat) => {
    const m = this.areaMed.get(x.ar);
    return x.psf >= 0.35 * this.cityMed[x.c] && x.psf <= 4 * this.cityMed[x.c] && (!m || (x.psf >= 0.45 * m && x.psf <= 2.5 * m));
  };

  /** 3 cheapest, 3 closest to the median, 3 most expensive (by price or by Rs/sqft). */
  picks(all: Flat[], rankBy: "price" | "psf") {
    const clean = all.filter(this.sane);
    const S = clean.length >= 9 ? clean : all;
    const key = rankBy === "psf" ? (x: Flat) => x.psf : (x: Flat) => x.p;
    const s = [...S].sort((a, b) => key(a) - key(b));
    const cheap = s.slice(0, 3);
    const high = s.slice(-3).reverse().filter((x) => !cheap.includes(x));
    const mid0 = s[Math.floor(s.length / 2)];
    const m = mid0 ? key(mid0) : 0;
    const mid = s.filter((x) => !cheap.includes(x) && !high.includes(x)).sort((a, b) => Math.abs(key(a) - m) - Math.abs(key(b) - m)).slice(0, 3);
    return { cheap, mid, high };
  }

  /** Same city, BHK and station (or locality), within ±30% of the size. */
  similar(x: Flat): Flat[] {
    return this.flats
      .filter((y) => y.id !== x.id && y.c === x.c && y.b === x.b && (x.st >= 0 ? y.st === x.st : y.ar === x.ar) && Math.abs(y.a / x.a - 1) < 0.3)
      .filter(this.sane)
      .sort((a, b) => Math.abs(a.a - x.a) - Math.abs(b.a - x.a));
  }

  short(x: Flat): string {
    return `${BHK(x.b)}, ${x.a.toLocaleString()} sqft for ${cr(x.p)} at ${cap(x.pj || this.data.areas[x.ar])}`;
  }

  // ---------- chat questions (ids go in brackets; the chat hides them on screen) ----------
  askGroup(S: Flat[], f: Filters, rankBy: "price" | "psf"): string | null {
    if (!S.length) return null;
    const p = this.picks(S, rankBy);
    const ids = (l: Flat[]) => l.map((x) => x.id).join(", ");
    const groups = [p.cheap.length && `cheapest: ${ids(p.cheap)}`, p.mid.length && `typical: ${ids(p.mid)}`, p.high.length && `premium: ${ids(p.high)}`].filter(Boolean).join("; ");
    return `Show me the cheapest, typical and premium flats for ${this.label(f)} (${S.length.toLocaleString()} ${S.length === 1 ? "flat matches" : "flats match"}), ranked by ${rankBy === "psf" ? "price per sqft" : "total price"} (ids in order, ${groups}).`;
  }

  askFlat(x: Flat): string {
    const sim = this.similar(x).slice(0, 5);
    return `Is this flat fairly priced: ${this.short(x)} (id ${x.id})? Then show it with similar flats nearby (ids ${[x.id, ...sim.map((y) => y.id)].join(", ")}).`;
  }

  askCompare(a: Flat, b: Flat): string {
    return `Compare these two flats: ${this.short(a)} and ${this.short(b)} (ids ${a.id}, ${b.id}). The first is bigger but cheaper. What's the catch?`;
  }
}
