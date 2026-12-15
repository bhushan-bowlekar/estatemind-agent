// ===============================
// lib/types.ts
// ===============================
// Shapes of what the backend sends (src/api/*, src/graph/tools.py, src/analysis.py).
// Prices are in crore (Cr); rent is in rupees per month.
// ===============================

/** A flat card from search_properties (ML API /recommend). */
export type Property = {
  id: string;
  project_name?: string | null;
  location?: string | null;
  city?: string | null;
  bed?: number | null;
  area?: number | null;
  price?: number | null;
  costpersqft?: number | null;
  furnish?: string | null;
  status?: string | null;
  builder?: string | null;
  station?: string | null;
  property_type?: string | null;
  ap_pjt_url?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  rent_min?: number | null;
  rent_max?: number | null;
  similarity?: number | null;
};

/** estimate_price (ML API /estimate). */
export type Estimate = {
  city: string;
  location: string;
  price: number;
  low: number;
  high: number;
  price_per_sqft: number;
  local_price_per_sqft: number;
  vs_local_pct: number;
  vs_local_text: string;
  compared_listings: number;
  compared_same_bhk: boolean;
  typical_error_pct: number;
};

export type Verdict = "fair" | "overpriced" | "underpriced" | "unknown";

/** analyze_property: asking price vs estimate, rent, yield. */
export type Analysis = {
  id: string;
  project_name?: string | null;
  location?: string | null;
  city?: string | null;
  bed?: number | null;
  area?: number | null;
  price?: number | null;
  price_per_sqft?: number | null;
  status?: string | null;
  furnish?: string | null;
  estimate: number | null;
  estimate_low: number | null;
  estimate_high: number | null;
  vs_estimate_pct: number | null;
  verdict: Verdict;
  local_price_per_sqft: number | null;
  rent_min: number | null;
  rent_max: number | null;
  gross_yield_pct: number | null;
};

export type WinFeature =
  | "lowest_price"
  | "biggest_area"
  | "lowest_price_per_sqft"
  | "best_value_vs_estimate"
  | "highest_rental_yield";

/** compare_properties: one analysis per flat + winner id per feature. */
export type Comparison = { flats: Analysis[]; winners: Partial<Record<WinFeature, string>> };

/** What the tools found in one answer (empty / null when a tool was not used). */
export type TurnResults = {
  properties: Property[];
  filters: Record<string, unknown>;
  estimate: Estimate | null;
  analysis: Analysis | null;
  comparison: Comparison | null;
};

export type ChatResponse = TurnResults & { thread_id: string; answer: string };

export type Message = TurnResults & { role: "user" | "assistant"; text: string };

export type Thread = { id: string; title: string; created_at: string; updated_at: string };
export type ThreadDetail = Thread & { messages: Message[] };

export type Saved = { property_id: string; property: Property; saved_at: string };

export type ReportKind = "analysis" | "comparison";
