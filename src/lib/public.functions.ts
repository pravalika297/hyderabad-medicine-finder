import { createServerFn } from "@tanstack/react-start";

import { createPublicClient } from "./supabase-public.server";

export const getMedicines = createServerFn({ method: "GET" }).handler(async () => {
  const sb = createPublicClient();
  const { data, error } = await sb
    .from("medicines")
    .select("id,name,brand,generic_name,composition,strength,dosage_form,category,requires_prescription")
    .order("name");
  if (error) {
    console.error("getMedicines", error.message);
    throw new Error("Could not load the medicine list");
  }
  return data;
});

export const getPharmacies = createServerFn({ method: "GET" }).handler(async () => {
  const sb = createPublicClient();
  const [pharmacies, reviews] = await Promise.all([
    sb
      .from("pharmacies")
      .select("id,name,phone,address,area,city,latitude,longitude")
      .eq("status", "approved")
      .order("name"),
    sb.from("pharmacy_reviews").select("pharmacy_id,rating"),
  ]);
  if (pharmacies.error) {
    console.error("getPharmacies", pharmacies.error.message);
    throw new Error("Could not load pharmacies");
  }
  const totals = new Map<string, { sum: number; count: number }>();
  for (const r of reviews.data ?? []) {
    const t = totals.get(r.pharmacy_id) ?? { sum: 0, count: 0 };
    t.sum += r.rating;
    t.count += 1;
    totals.set(r.pharmacy_id, t);
  }
  return pharmacies.data.map((p) => {
    const t = totals.get(p.id);
    return { ...p, rating: t ? t.sum / t.count : null, reviewCount: t?.count ?? 0 };
  });
});
