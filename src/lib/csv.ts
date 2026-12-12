import { normalize, type MedicineLite } from "./matching";

export interface CsvStockRow {
  medicine_id: string;
  medicine_name: string;
  batch_number: string;
  manufacturing_date: string | null;
  expiry_date: string;
  quantity: number;
  price: number | null;
}

export const CSV_TEMPLATE =
  "medicine_name,batch_number,manufacturing_date,expiry_date,quantity,price\nDolo 650,BX1024,2026-06-01,2028-05-31,120,30.50\nPan 40,PN7781,2026-08-15,2028-07-31,60,155\n";

function splitLine(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      cells.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Parse an inventory CSV. Rows whose medicine is not in the verified list are rejected, never created. */
export function parseInventoryCsv(
  text: string,
  medicines: MedicineLite[],
): { rows: CsvStockRow[]; errors: string[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  const errors: string[] = [];
  const rows: CsvStockRow[] = [];
  const header = splitLine(lines[0] ?? "").map((h) => h.toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const required = ["medicine_name", "expiry_date", "quantity"];
  const missing = required.filter((r) => col(r) === -1);
  if (missing.length > 0) {
    return { rows, errors: [`Missing column(s): ${missing.join(", ")}`] };
  }
  const byName = new Map(medicines.map((m) => [normalize(m.name), m]));
  lines.slice(1).forEach((line, idx) => {
    const cells = splitLine(line);
    const get = (name: string) => (col(name) === -1 ? "" : (cells[col(name)] ?? ""));
    const rowNo = idx + 2;
    const med = byName.get(normalize(get("medicine_name")));
    if (!med) {
      errors.push(`Row ${rowNo}: "${get("medicine_name")}" is not in the verified medicine list`);
      return;
    }
    const expiry = get("expiry_date");
    if (!DATE_RE.test(expiry)) {
      errors.push(`Row ${rowNo}: expiry_date must be YYYY-MM-DD`);
      return;
    }
    const mfg = get("manufacturing_date");
    if (mfg && !DATE_RE.test(mfg)) {
      errors.push(`Row ${rowNo}: manufacturing_date must be YYYY-MM-DD`);
      return;
    }
    const quantity = Number(get("quantity"));
    if (!Number.isInteger(quantity) || quantity < 0) {
      errors.push(`Row ${rowNo}: quantity must be a whole number, 0 or more`);
      return;
    }
    const priceText = get("price");
    const price = priceText === "" ? null : Number(priceText);
    if (price !== null && (Number.isNaN(price) || price < 0)) {
      errors.push(`Row ${rowNo}: price must be a number`);
      return;
    }
    rows.push({
      medicine_id: med.id,
      medicine_name: med.name,
      batch_number: get("batch_number"),
      manufacturing_date: mfg || null,
      expiry_date: expiry,
      quantity,
      price,
    });
  });
  return { rows, errors };
}
