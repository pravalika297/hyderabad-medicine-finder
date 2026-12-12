import { streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";

const readingSchema = z.object({
  is_prescription: z.boolean(),
  medicines: z.array(
    z.object({
      written_text: z.string(),
      strength: z.string(),
      dosage: z.string(),
      legibility: z.number(),
    }),
  ),
});

export type PrescriptionReading = z.infer<typeof readingSchema>;

const INSTRUCTIONS = `You transcribe medical prescriptions. You are a reader, not a clinician.
Rules:
- Copy each medicine name exactly as written. Do not correct, expand, translate or replace it with another medicine or a generic equivalent.
- "strength" is the strength written next to the medicine (for example "500 mg"). Use an empty string when it is missing or illegible.
- "dosage" is the written dosing instruction (for example "1-0-1 after food, 5 days"). Use an empty string when it is missing or illegible.
- "legibility" is 0-100: how clearly the medicine name can be read. Printed text is 90+. Handwriting you had to guess at is below 60. Never raise the number because a guess looks plausible.
- Include unclear entries with a low legibility rather than dropping or inventing them.
- Give no medical advice, no alternatives and no extra medicines.
- If the document is not a prescription or contains no medicines, set is_prescription to false and return an empty list.`;

/** Reads the medicine lines off a prescription image or PDF. The file is passed through and never stored. */
export async function readPrescription(
  mimeType: string,
  base64: string,
  fileName: string,
): Promise<PrescriptionReading> {
  const dataUrl = `data:${mimeType};base64,${base64}`;
  const filePart =
    mimeType === "application/pdf"
      ? ({ type: "input_file", filename: fileName || "prescription.pdf", file_data: dataUrl } as const)
      : ({ type: "input_image", image_url: dataUrl, detail: "high" } as const);

  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions: INSTRUCTIONS,
    input: [
      {
        role: "user",
        content: [{ type: "input_text", text: "Transcribe the medicines written on this prescription." }, filePart],
      },
    ],
    text: {
      format: {
        type: "json_schema",
        name: "prescription_reading",
        strict: true,
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["is_prescription", "medicines"],
          properties: {
            is_prescription: { type: "boolean" },
            medicines: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["written_text", "strength", "dosage", "legibility"],
                properties: {
                  written_text: { type: "string" },
                  strength: { type: "string" },
                  dosage: { type: "string" },
                  legibility: { type: "number" },
                },
              },
            },
          },
        },
      },
    },
  });

  let text = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") text += event.delta;
  }
  return readingSchema.parse(JSON.parse(text));
}
