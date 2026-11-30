import { and, eq, inArray, isNull } from 'drizzle-orm';
import * as XLSX from 'xlsx';
import { db } from '@/db/client';
import {
  expense,
  groceryItem,
  guest,
  vendor,
  vyavharEntry,
} from '@/db/schema';
import { readBase64File } from '@/adapters/files';

export type ImportTarget = 'guest' | 'vendor' | 'vyavhar' | 'grocery' | 'expense';

export interface ParsedSpreadsheet {
  sheetName: string;
  headers: string[];
  rows: Array<Record<string, string>>;
}

export async function parseSpreadsheet(uri: string): Promise<ParsedSpreadsheet> {
  const b64 = await readBase64File(uri);
  const wb = XLSX.read(b64, { type: 'base64' });
  const sheetName = wb.SheetNames[0] ?? 'Sheet1';
  const sheet = wb.Sheets[sheetName];
  if (!sheet) {
    return { sheetName, headers: [], rows: [] };
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
  });

  if (matrix.length === 0) {
    return { sheetName, headers: [], rows: [] };
  }

  const rawHeaders = (matrix[0] ?? []).map((h, idx) => {
    const trimmed = String(h ?? '').trim();
    return trimmed || `Column_${idx + 1}`;
  });

  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < matrix.length; i++) {
    const rawRow = matrix[i] ?? [];
    const hasValue = rawRow.some((cell) => String(cell ?? '').trim() !== '');
    if (!hasValue) continue;

    const record: Record<string, string> = {};
    for (let c = 0; c < rawHeaders.length; c++) {
      record[rawHeaders[c]] = String(rawRow[c] ?? '').trim();
    }
    rows.push(record);
  }

  return { sheetName, headers: rawHeaders, rows };
}

const SYNONYM_DICTIONARY: Record<ImportTarget, Record<string, string[]>> = {
  guest: {
    name: ['name', 'naam', 'नाम', 'guest', 'guest name', 'अतिथि', 'मेहमान', 'full name'],
    phone: ['phone', 'mobile', 'mob', 'contact', 'number', 'फ़ोन', 'फोन', 'मोबाइल', 'संपर्क', 'नंबर'],
    relation: ['relation', 'rishta', 'रिश्ता', 'संबंध', 'nata', 'नाता'],
    village: ['village', 'gaon', 'गाँव', 'गांव', 'city', 'शहर', 'address', 'पता', 'स्थान'],
    side: ['side', 'paksh', 'पक्ष', 'ladki', 'ladka', 'लड़की', 'लड़का'],
    partySize: ['party', 'party size', 'members', 'count', 'सदस्य', 'संख्या', 'लोग', 'guests'],
    rsvp: ['rsvp', 'status', 'स्थिति', 'confirmed', 'आएंगे'],
    notes: ['notes', 'note', 'remark', 'टिप', 'टिप्पणी', 'विवरण'],
  },
  vendor: {
    name: ['name', 'naam', 'नाम', 'vendor', 'shop', 'दुकान', 'व्यापारी', 'फर्म'],
    serviceType: ['service', 'category', 'kaam', 'काम', 'सेवा', 'प्रकार', 'type'],
    phone: ['phone', 'mobile', 'mob', 'contact', 'फ़ोन', 'फोन', 'मोबाइल', 'नंबर'],
    altPhone: ['alt phone', 'alternate', 'दूसरा नंबर', 'अन्य फ़ोन'],
    address: ['address', 'pata', 'पता', 'village', 'city', 'स्थान'],
    notes: ['notes', 'note', 'टिप्पणी', 'विवरण'],
  },
  vyavhar: {
    personName: ['name', 'naam', 'person', 'नाम', 'व्यक्ति', 'अतिथि', 'किससे'],
    village: ['village', 'gaon', 'गाँव', 'गांव', 'city', 'शहर', 'पता'],
    relation: ['relation', 'rishta', 'रिश्ता', 'संबंध'],
    phone: ['phone', 'mobile', 'फ़ोन', 'फोन', 'मोबाइल'],
    direction: ['direction', 'type', 'लेन', 'देन', 'received', 'given', 'लिया', 'दिया'],
    kind: ['kind', 'cash', 'gift', 'नकद', 'उपहार', 'सामान'],
    amount: ['amount', 'rupees', 'rs', 'rashi', 'राशि', 'रकम', 'शगुन', 'पैसे', 'रुपये'],
    giftDesc: ['gift', 'gift desc', 'item', 'उपहार विवरण', 'वस्तु'],
    notes: ['notes', 'note', 'टिप्पणी', 'विवरण'],
  },
  grocery: {
    name: ['name', 'item', 'saman', 'नाम', 'सामान', 'सामग्री', 'वस्तु'],
    nameHi: ['hindi', 'name hi', 'हिंदी नाम', 'हिंदी'],
    qty: ['qty', 'quantity', 'मात्रा', 'संख्या', 'कितना'],
    unit: ['unit', 'इकाई', 'kg', 'pcs', 'माप'],
    rate: ['rate', 'price', 'dam', 'दर', 'दाम', 'भाव', 'कीमत'],
    notes: ['notes', 'note', 'टिप्पणी', 'विवरण'],
  },
  expense: {
    title: ['title', 'name', 'kharch', 'नाम', 'खर्च', 'मद', 'विवरण'],
    amount: ['amount', 'total', 'rupees', 'rs', 'राशि', 'रकम', 'कुल', 'रुपये'],
    notes: ['notes', 'note', 'टिप्पणी'],
  },
};

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function autoMapColumns(
  headers: string[],
  target: ImportTarget
): Record<string, string | null> {
  const dict = SYNONYM_DICTIONARY[target];
  const result: Record<string, string | null> = {};
  const usedHeaders = new Set<string>();

  const normalizedHeaders = headers.map((h) => ({
    raw: h,
    norm: normalizeHeader(h),
  }));

  for (const [field, synonyms] of Object.entries(dict)) {
    let matched: string | null = null;

    // 1. Exact synonym match
    for (const h of normalizedHeaders) {
      if (usedHeaders.has(h.raw)) continue;
      if (synonyms.some((syn) => h.norm === normalizeHeader(syn))) {
        matched = h.raw;
        break;
      }
    }

    // 2. Substring match
    if (!matched) {
      for (const h of normalizedHeaders) {
        if (usedHeaders.has(h.raw)) continue;
        if (
          synonyms.some((syn) => {
            const ns = normalizeHeader(syn);
            return h.norm.includes(ns) || ns.includes(h.norm);
          })
        ) {
          matched = h.raw;
          break;
        }
      }
    }

    if (matched) {
      usedHeaders.add(matched);
    }
    result[field] = matched;
  }

  return result;
}

export async function undoImportBatch(batchId: string): Promise<number> {
  const now = Date.now();
  const tables = [guest, vendor, expense, groceryItem, vyavharEntry] as const;
  let totalReverted = 0;

  for (const tbl of tables) {
    const matching = await db
      .select({ id: tbl.id })
      .from(tbl)
      .where(and(eq(tbl.importBatchId, batchId), isNull(tbl.deletedAt)));

    if (matching.length > 0) {
      await db
        .update(tbl)
        .set({ deletedAt: now, updatedAt: now })
        .where(
          inArray(
            tbl.id,
            matching.map((m) => m.id)
          )
        );
      totalReverted += matching.length;
    }
  }

  return totalReverted;
}
