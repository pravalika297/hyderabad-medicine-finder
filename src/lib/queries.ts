import { queryOptions } from "@tanstack/react-query";

import { getMedicines, getPharmacies } from "./public.functions";

export const medicinesQuery = queryOptions({
  queryKey: ["medicines"],
  queryFn: () => getMedicines(),
  staleTime: 5 * 60_000,
});

export const pharmaciesQuery = queryOptions({
  queryKey: ["pharmacies"],
  queryFn: () => getPharmacies(),
  staleTime: 60_000,
});

export type PharmacySummary = Awaited<ReturnType<typeof getPharmacies>>[number];
