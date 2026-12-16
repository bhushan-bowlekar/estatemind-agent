// ===============================
// lib/format.ts
// ===============================
// Number and text formatting for cards. Prices come in crore (Cr).
// ===============================

const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** 1.18 -> "₹1.18 Cr", 0.89 -> "₹89 L" */
export function crore(v: number | null | undefined): string {
  if (!isNum(v)) return "–";
  if (v < 1) return `₹${Math.round(v * 100)} L`;
  return `₹${v.toFixed(2).replace(/\.?0+$/, "")} Cr`;
}

/** 20380 -> "₹20,380" */
export function rupees(v: number | null | undefined): string {
  return isNum(v) ? `₹${inr.format(v)}` : "–";
}

export function perSqft(v: number | null | undefined): string {
  return isNum(v) ? `${rupees(v)}/sqft` : "–";
}

export function sqft(v: number | null | undefined): string {
  return isNum(v) ? `${inr.format(v)} sqft` : "–";
}

export function bhk(v: number | null | undefined): string {
  return isNum(v) ? `${v} BHK` : "–";
}

/** 12.3 -> "+12.3%", -4 -> "-4%" */
export function signedPct(v: number | null | undefined): string {
  if (!isNum(v)) return "–";
  return `${v > 0 ? "+" : ""}${v}%`;
}

export function pct(v: number | null | undefined): string {
  return isNum(v) ? `${v}%` : "–";
}

/** "rustomjee la vie" -> "Rustomjee La Vie" (data is stored lowercase). */
export function title(v: string | null | undefined): string {
  return v ? v.replace(/\b\w/g, (c) => c.toUpperCase()) : "";
}

type Named = {
  project_name?: string | null;
  location?: string | null;
  city?: string | null;
  bed?: number | null;
};

/** Project name, or "2 BHK in Thane" when the listing has none (many scraped ones do not). */
export function flatName(f: Named): string {
  if (f.project_name) return title(f.project_name);
  const place = title(f.location) || title(f.city);
  const size = isNum(f.bed) ? bhk(f.bed) : "Flat";
  return place ? `${size} in ${place}` : size;
}

/**
 * Hide flat ids on screen: "Analyze X (id cardid123)" -> "Analyze X", and
 * "... (ids in order, cheapest: cardid1, cardid2; ...)" -> "..." (market insights questions).
 * The ids stay in the messages (the agent's tools need them); people do not.
 */
export function hideIds(text: string): string {
  return text
    .replace(/\s*\(\s*ids?\b[^()]*cardid\d+[^()]*\)/gi, "")
    .replace(/\s*\(\s*ids\b[^()]*$/i, "") // a chat title cut off inside the brackets
    .replace(/\bcardid\d+\b/gi, "")
    .replace(/\s*\(\s*\)/g, "") // "Cheapest flat (cardid1)" -> "Cheapest flat"
    .trim();
}

export { isNum };
