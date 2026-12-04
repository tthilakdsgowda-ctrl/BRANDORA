import { inflateRawSync } from "node:zlib";

export interface ParsedTabularSheet {
  headers: string[];
  rows: Record<string, string>[];
}

export const PIM_TARGET_FIELDS = [
  "title",
  "sku",
  "model_number",
  "category",
  "subcategory",
  "description",
  "image_url",
  "price",
  "currency",
  "availability",
  "official_store_url",
  "country_code",
  "size",
  "color",
  "model_variant",
] as const;

export type PimTargetField = (typeof PIM_TARGET_FIELDS)[number];

/**
 * RFC-4180 compliant CSV parser handling quoted fields, escaped quotes, and BOM.
 */
export function parseCsvText(rawText: string, maxRows = 2500): ParsedTabularSheet {
  const text = rawText.replace(/^\uFEFF/, "");
  const matrix: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) matrix.push(row);
      row = [];
      field = "";
      if (matrix.length > maxRows) break;
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) matrix.push(row);
  }

  if (matrix.length === 0) return { headers: [], rows: [] };
  const headers = matrix[0].map((h, idx) => h || `column_${idx + 1}`);
  const rows = matrix.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = cols[i] ?? "";
    });
    return obj;
  });

  return { headers, rows };
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, "").toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i += 1) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

/**
 * Pure Node OOXML (.xlsx) ZIP+XML parser using built-in node:zlib (no external Excel package needed).
 * Extracts ZIP entries, reads xl/sharedStrings.xml and the first xl/worksheets/sheet*.xml.
 */
export function parseXlsxBuffer(buffer: Buffer, maxRows = 2500): ParsedTabularSheet {
  // Scan local ZIP file headers (PK\x03\x04)
  const files = new Map<string, Buffer>();
  let offset = 0;

  while (offset + 30 <= buffer.length) {
    if (buffer.readUInt32LE(offset) !== 0x04034b50) break;
    const compressionMethod = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const entryName = buffer.subarray(nameStart, nameStart + nameLen).toString("utf8");
    const payload = buffer.subarray(dataStart, dataStart + compressedSize);

    if (
      entryName === "xl/sharedStrings.xml" ||
      /^xl\/worksheets\/sheet\d+\.xml$/.test(entryName)
    ) {
      if (compressionMethod === 0) {
        files.set(entryName, payload);
      } else if (compressionMethod === 8) {
        files.set(entryName, inflateRawSync(payload));
      }
    }

    if (compressedSize === 0 && compressionMethod === 8) break;
    offset = dataStart + compressedSize;
  }

  const sharedStringsXml = files.get("xl/sharedStrings.xml")?.toString("utf8") ?? "";
  const sharedStrings: string[] = [];
  const siRegex = /<si>([\s\S]*?)<\/si>/g;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(sharedStringsXml))) {
    const tParts: string[] = [];
    const tRegex = /<t[^>]*>([\s\S]*?)<\/t>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(siMatch[1]))) {
      tParts.push(decodeXmlEntities(tMatch[1]));
    }
    sharedStrings.push(tParts.join(""));
  }

  const sheetEntry = Array.from(files.keys())
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k))
    .sort()[0];

  if (!sheetEntry) {
    throw new Error("Invalid .xlsx workbook: no worksheet XML found.");
  }

  const sheetXml = files.get(sheetEntry)!.toString("utf8");
  const matrix: string[][] = [];
  const rowRegex = /<row[^>]*>([\s\S]*?)<\/row>/g;
  let rMatch: RegExpExecArray | null;

  while ((rMatch = rowRegex.exec(sheetXml)) && matrix.length <= maxRows) {
    const rowCells: string[] = [];
    const cellRegex = /<c\s+([^>]*)>([\s\S]*?)<\/c>/g;
    let cMatch: RegExpExecArray | null;
    while ((cMatch = cellRegex.exec(rMatch[1]))) {
      const attrs = cMatch[1];
      const inner = cMatch[2];
      const refMatch = attrs.match(/r="([A-Z]+\d+)"/i);
      const typeMatch = attrs.match(/t="([^"]+)"/i);
      const cellIdx = refMatch ? colRefToIndex(refMatch[1]) : rowCells.length;
      const cellType = typeMatch ? typeMatch[1] : "";

      let val = "";
      if (cellType === "inlineStr") {
        const tM = inner.match(/<t[^>]*>([\s\S]*?)<\/t>/);
        val = tM ? decodeXmlEntities(tM[1]) : "";
      } else {
        const vM = inner.match(/<v>([\s\S]*?)<\/v>/);
        const rawV = vM ? decodeXmlEntities(vM[1]) : "";
        val =
          cellType === "s" && rawV !== ""
            ? sharedStrings[Number(rawV)] ?? ""
            : rawV;
      }

      while (rowCells.length <= cellIdx) rowCells.push("");
      rowCells[cellIdx] = val.trim();
    }
    if (rowCells.some((v) => v.length > 0)) matrix.push(rowCells);
  }

  if (matrix.length === 0) return { headers: [], rows: [] };
  const headers = matrix[0].map((h, i) => h || `column_${i + 1}`);
  const rows = matrix.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = cols[i] ?? "";
    });
    return obj;
  });

  return { headers, rows };
}

const COLUMN_ALIASES: Record<PimTargetField, string[]> = {
  title: ["title", "product name", "name", "product_name", "item"],
  sku: ["sku", "product sku", "variant sku", "sku_code"],
  model_number: ["model", "model number", "model_number", "mpn", "part number"],
  category: ["category", "primary category", "product_category"],
  subcategory: ["subcategory", "sub_category", "sub category"],
  description: ["description", "details", "summary", "product description"],
  image_url: ["image", "image url", "image_url", "photo", "thumbnail"],
  price: ["price", "unit price", "amount", "price_usd"],
  currency: ["currency", "curr", "price_currency"],
  availability: ["availability", "stock status", "status", "stock"],
  official_store_url: ["url", "product url", "official_store_url", "store url", "link"],
  country_code: ["country", "country_code", "origin"],
  size: ["size", "dimension", "variant size"],
  color: ["color", "colour", "finish", "variant color"],
  model_variant: ["variant", "model_variant", "edition"],
};

export function autoSuggestColumnMapping(
  headers: string[]
): Partial<Record<PimTargetField, string>> {
  const mapping: Partial<Record<PimTargetField, string>> = {};
  const lowerHeaders = headers.map((h) => ({ raw: h, norm: h.toLowerCase().trim() }));

  for (const field of PIM_TARGET_FIELDS) {
    const aliases = COLUMN_ALIASES[field];
    const match = lowerHeaders.find(
      (h) => h.norm === field || aliases.includes(h.norm)
    );
    if (match) mapping[field] = match.raw;
  }
  return mapping;
}
