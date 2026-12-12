import { describe, expect, it } from "vitest";

import { expiryRisk, forecastDemand } from "@/lib/analytics";
import { parseInventoryCsv } from "@/lib/csv";
import { coverage, haversineKm, isExpired, summarizeAvailability, type StockRow } from "@/lib/domain";
import { combineConfidence, matchMedicine, searchMedicines, type MedicineLite } from "@/lib/matching";

const now = new Date("2026-12-12T06:00:00Z");
const fresh = "2026-12-11T06:00:00Z";
const row = (over: Partial<StockRow>): StockRow => ({
  expiry_date: "2027-12-01",
  quantity: 50,
  price: 20,
  low_stock_threshold: 10,
  updated_at: fresh,
  ...over,
});

const med = (id: string, name: string, generic: string, strength: string): MedicineLite => ({
  id,
  name,
  brand: "",
  generic_name: generic,
  composition: `${generic} ${strength}`,
  strength,
  dosage_form: "Tablet",
  category: "General",
  requires_prescription: false,
});
const list = [
  med("1", "Dolo 650", "Paracetamol", "650 mg"),
  med("2", "Crocin Advance", "Paracetamol", "500 mg"),
  med("3", "Calpol 500", "Paracetamol", "500 mg"),
  med("4", "Pan 40", "Pantoprazole", "40 mg"),
  med("5", "Azithral 500", "Azithromycin", "500 mg"),
];

describe("stock status", () => {
  it("never counts expired stock as available", () => {
    expect(isExpired("2026-12-11", now)).toBe(true);
    expect(isExpired("2026-12-12", now)).toBe(false);
    const a = summarizeAvailability([row({ expiry_date: "2026-11-01", quantity: 500 })], now);
    expect(a.status).toBe("out_of_stock");
    expect(a.quantity).toBe(0);
  });

  it("ignores an expired batch but counts a valid one", () => {
    const a = summarizeAvailability(
      [row({ expiry_date: "2026-11-01", quantity: 500 }), row({ quantity: 30, price: 25 })],
      now,
    );
    expect(a).toMatchObject({ status: "available", quantity: 30, price: 25 });
  });

  it("shows outdated inventory as not confirmed, never as available", () => {
    const a = summarizeAvailability([row({ updated_at: "2026-12-01T06:00:00Z" })], now);
    expect(a.status).toBe("not_confirmed");
  });

  it("labels limited and out of stock", () => {
    expect(summarizeAvailability([row({ quantity: 6 })], now).status).toBe("limited");
    expect(summarizeAvailability([row({ quantity: 0 })], now).status).toBe("out_of_stock");
  });

  it("tells apart pharmacies that stock all, some or none of a prescription", () => {
    expect(coverage(["available", "limited"])).toBe("all");
    expect(coverage(["available", "out_of_stock"])).toBe("some");
    expect(coverage(["not_confirmed", "out_of_stock"])).toBe("none");
  });
});

describe("medicine matching", () => {
  it("matches a slightly misspelt brand to the verified record", () => {
    const m = matchMedicine("Dollo 650", "650 mg", list);
    expect(m.medicine?.id).toBe("1");
    expect(m.ambiguous).toBe(false);
  });

  it("does not pick a brand automatically when only the generic name is written", () => {
    const m = matchMedicine("Paracetamol", "500 mg", list);
    expect(m.ambiguous).toBe(true);
    expect(combineConfidence(95, m).level).toBe("low");
  });

  it("returns nothing for text that is not in the verified list", () => {
    const m = matchMedicine("Xyzobrane", "", list);
    expect(m.medicine).toBeNull();
    expect(combineConfidence(90, m).level).toBe("not_found");
  });

  it("lowers confidence when handwriting is unclear", () => {
    const m = matchMedicine("Pan 40", "40 mg", list);
    expect(combineConfidence(95, m).level).toBe("high");
    expect(combineConfidence(50, m).level).toBe("low");
  });

  it("suggests by brand, generic name and composition", () => {
    expect(searchMedicines("parac", list).map((m) => m.id)).toEqual(expect.arrayContaining(["1", "2", "3"]));
    expect(searchMedicines("azith", list)[0]?.id).toBe("5");
  });
});

describe("pharmacy analytics", () => {
  it("estimates demand from past stock movement", () => {
    const moves = Array.from({ length: 28 }, (_, i) => ({
      medicine_id: "1",
      change_type: "stock_out",
      quantity_change: -2,
      created_at: new Date(now.getTime() - (i + 1) * 86_400_000).toISOString(),
    }));
    const f = forecastDemand(moves, now)[0];
    expect(f?.forecast7).toBeGreaterThanOrEqual(10);
    expect(f?.forecast7).toBeLessThanOrEqual(14);
    expect(f?.last30).toBe(56);
  });

  it("flags stock that will expire before it sells", () => {
    expect(expiryRisk("2026-12-01", 10, 1, now).risk).toBe("expired");
    expect(expiryRisk("2026-12-30", 100, 1, now).risk).toBe("high");
    expect(expiryRisk("2028-01-01", 100, 1, now).risk).toBe("low");
  });
});

describe("csv import", () => {
  it("rejects medicines that are not in the verified list", () => {
    const csv = "medicine_name,expiry_date,quantity,price\nDolo 650,2028-01-31,40,30\nMystery Pill,2028-01-31,5,9\n";
    const r = parseInventoryCsv(csv, list);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ medicine_id: "1", quantity: 40, price: 30 });
    expect(r.errors[0]).toContain("Mystery Pill");
  });
});

describe("distance", () => {
  it("measures Ameerpet to Gachibowli at roughly 10.5 km", () => {
    const d = haversineKm({ lat: 17.4375, lng: 78.4483 }, { lat: 17.4401, lng: 78.3489 });
    expect(d).toBeGreaterThan(10);
    expect(d).toBeLessThan(11);
  });
});
