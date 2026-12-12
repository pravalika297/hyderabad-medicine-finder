// Core availability rules for MediFind AI. Pure functions, covered by src/test/rules.test.ts.

export const STALE_AFTER_DAYS = 7;
export const NEAR_EXPIRY_DAYS = 60;

export type StockStatus = "available" | "limited" | "out_of_stock" | "not_confirmed";

export const STATUS_LABEL: Record<StockStatus, string> = {
  available: "Available",
  limited: "Limited Stock",
  out_of_stock: "Out of Stock",
  not_confirmed: "Availability Not Confirmed",
};

export interface StockRow {
  expiry_date: string;
  quantity: number;
  price: number | null;
  low_stock_threshold: number;
  updated_at: string;
}

export interface Availability {
  status: StockStatus;
  quantity: number;
  price: number | null;
  updatedAt: string | null;
}

const DAY_MS = 86_400_000;

export function toDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Whole days from today to the given date (negative when the date has passed). */
export function daysUntil(dateStr: string, now: Date = new Date()): number {
  const target = Date.parse(`${dateStr.slice(0, 10)}T00:00:00Z`);
  const today = Date.parse(`${toDateOnly(now)}T00:00:00Z`);
  return Math.round((target - today) / DAY_MS);
}

export function isExpired(expiryDate: string, now: Date = new Date()): boolean {
  return daysUntil(expiryDate, now) < 0;
}

export type ExpiryState = "expired" | "near_expiry" | "ok";

export function expiryState(expiryDate: string, now: Date = new Date()): ExpiryState {
  const days = daysUntil(expiryDate, now);
  if (days < 0) return "expired";
  if (days <= NEAR_EXPIRY_DAYS) return "near_expiry";
  return "ok";
}

/**
 * Combine all stock entries (batches) a pharmacy holds for one medicine into what a patient sees.
 * Expired batches never count. Stock not updated for STALE_AFTER_DAYS is never shown as available.
 */
export function summarizeAvailability(rows: StockRow[], now: Date = new Date()): Availability {
  const valid = rows.filter((r) => !isExpired(r.expiry_date, now));
  if (valid.length === 0) {
    return { status: "out_of_stock", quantity: 0, price: null, updatedAt: null };
  }
  const quantity = valid.reduce((sum, r) => sum + r.quantity, 0);
  const prices = valid.filter((r) => r.price !== null && r.quantity > 0).map((r) => Number(r.price));
  const price = prices.length > 0 ? Math.min(...prices) : null;
  const updatedAt = valid.map((r) => r.updated_at).sort().at(-1) ?? null;
  const threshold = Math.max(...valid.map((r) => r.low_stock_threshold));
  const stale =
    updatedAt === null || now.getTime() - Date.parse(updatedAt) > STALE_AFTER_DAYS * DAY_MS;

  let status: StockStatus;
  if (stale) status = "not_confirmed";
  else if (quantity <= 0) status = "out_of_stock";
  else if (quantity <= threshold) status = "limited";
  else status = "available";
  return { status, quantity, price, updatedAt };
}

export type Coverage = "all" | "some" | "none";

/** For a multi-medicine search: does the pharmacy stock all, some or none of the requested items? */
export function coverage(statuses: StockStatus[]): Coverage {
  const inStock = statuses.filter((s) => s === "available" || s === "limited").length;
  if (statuses.length > 0 && inStock === statuses.length) return "all";
  return inStock > 0 ? "some" : "none";
}

export interface LatLng {
  lat: number;
  lng: number;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
}

export function formatPrice(price: number | null): string {
  return price === null ? "Price not provided" : `₹${Number(price).toFixed(2)}`;
}

export function directionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function timeAgo(iso: string | null, now: Date = new Date()): string {
  if (!iso) return "unknown";
  const mins = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}
