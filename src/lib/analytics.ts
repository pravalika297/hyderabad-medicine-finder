// Demand estimate and expiry risk from stock movement. Simple statistics, not a trained model.
import { daysUntil } from "./domain";

export interface Movement {
  medicine_id: string;
  change_type: string;
  quantity_change: number;
  created_at: string;
}

export interface DemandForecast {
  medicineId: string;
  last30: number;
  avgDaily: number;
  forecast7: number;
  forecast30: number;
  trend: "rising" | "falling" | "steady";
}

const DAY_MS = 86_400_000;

/** Weighted moving average: the last 14 days count for 65%, days 15-56 for 35%. */
export function forecastDemand(movements: Movement[], now: Date = new Date()): DemandForecast[] {
  const byMedicine = new Map<string, { recent: number; older: number; last30: number }>();
  for (const mv of movements) {
    if (mv.change_type !== "stock_out") continue;
    const age = (now.getTime() - Date.parse(mv.created_at)) / DAY_MS;
    if (age < 0 || age > 56) continue;
    const units = Math.abs(mv.quantity_change);
    const entry = byMedicine.get(mv.medicine_id) ?? { recent: 0, older: 0, last30: 0 };
    if (age <= 14) entry.recent += units;
    else entry.older += units;
    if (age <= 30) entry.last30 += units;
    byMedicine.set(mv.medicine_id, entry);
  }
  const out: DemandForecast[] = [];
  for (const [medicineId, e] of byMedicine) {
    const recentRate = e.recent / 14;
    const olderRate = e.older / 42;
    const avgDaily = olderRate === 0 ? recentRate : 0.65 * recentRate + 0.35 * olderRate;
    const trend =
      olderRate === 0 || Math.abs(recentRate - olderRate) <= olderRate * 0.15
        ? "steady"
        : recentRate > olderRate
          ? "rising"
          : "falling";
    out.push({
      medicineId,
      last30: e.last30,
      avgDaily,
      forecast7: Math.ceil(avgDaily * 7),
      forecast30: Math.ceil(avgDaily * 30),
      trend,
    });
  }
  return out.sort((a, b) => b.forecast30 - a.forecast30);
}

export type ExpiryRisk = "expired" | "high" | "medium" | "low";

/** Risk that stock expires unsold: days left versus how fast it has been selling. */
export function expiryRisk(
  expiryDate: string,
  quantity: number,
  avgDaily: number,
  now: Date = new Date(),
): { risk: ExpiryRisk; daysLeft: number; likelyUnsold: number } {
  const daysLeft = daysUntil(expiryDate, now);
  if (daysLeft < 0) return { risk: "expired", daysLeft, likelyUnsold: quantity };
  const likelyUnsold = Math.max(0, Math.round(quantity - avgDaily * daysLeft));
  let risk: ExpiryRisk = "low";
  if (quantity > 0 && (daysLeft <= 30 || (daysLeft <= 90 && likelyUnsold > quantity / 2))) risk = "high";
  else if (quantity > 0 && daysLeft <= 60) risk = "medium";
  return { risk, daysLeft, likelyUnsold };
}
