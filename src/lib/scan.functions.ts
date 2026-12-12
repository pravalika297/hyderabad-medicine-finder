import { createServerFn } from "@tanstack/react-start";
import { GatewayError } from "@lovable.dev/ai-gateway";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { combineConfidence, matchMedicine, type ScanItem } from "./matching";
import { readPrescription } from "./scan.server";

const inputSchema = z.object({
  fileName: z.string().max(200),
  mimeType: z.enum(["image/jpeg", "image/png", "application/pdf"]),
  dataBase64: z.string().min(1400).max(8_000_000),
});

export type ScanResult =
  | { ok: true; prescriptionId: string | null; isPrescription: boolean; items: ScanItem[] }
  | { ok: false; error: string };

export const scanPrescription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => inputSchema.parse(d))
  .handler(async ({ data, context }): Promise<ScanResult> => {
    let reading;
    try {
      reading = await readPrescription(data.mimeType, data.dataBase64, data.fileName);
    } catch (error) {
      if (error instanceof GatewayError) {
        console.error("scanPrescription gateway error", error.code, error.httpStatus);
        if (error.httpStatus === 402) {
          return { ok: false, error: "The AI reader has run out of credits. Please ask the site owner to top up." };
        }
        if (error.httpStatus === 429) {
          return { ok: false, error: "The AI reader is busy right now. Please try again in a minute." };
        }
        return { ok: false, error: "The prescription could not be read. Please try a clearer photo." };
      }
      console.error("scanPrescription failed", error);
      return { ok: false, error: "The prescription could not be read. Please try a clearer photo." };
    }

    const { data: medicines, error: medError } = await context.supabase
      .from("medicines")
      .select("id,name,brand,generic_name,composition,strength,dosage_form,category,requires_prescription");
    if (medError) {
      console.error("scanPrescription medicines", medError.message);
      return { ok: false, error: "The verified medicine list could not be loaded. Please try again." };
    }

    const items: ScanItem[] = reading.medicines.map((line) => {
      const match = matchMedicine(line.written_text, line.strength, medicines);
      const { confidence, level } = combineConfidence(line.legibility, match);
      return {
        writtenText: line.written_text,
        strength: line.strength,
        dosage: line.dosage,
        medicineId: match.medicine?.id ?? null,
        confidence,
        level,
        ambiguous: match.ambiguous,
      };
    });

    // Only the reading is kept for the patient's history; the image itself is not stored.
    const { data: saved, error: saveError } = await context.supabase
      .from("prescriptions")
      .insert({ user_id: context.userId, file_name: data.fileName, items: JSON.parse(JSON.stringify(items)) })
      .select("id")
      .single();
    if (saveError) console.error("scanPrescription save", saveError.message);

    return { ok: true, prescriptionId: saved?.id ?? null, isPrescription: reading.is_prescription, items };
  });
