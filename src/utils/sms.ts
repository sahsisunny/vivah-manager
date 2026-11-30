/**
 * SMS template rendering, sanitization, and GSM-7 vs Unicode segment counting.
 */

const GSM7_CHARS =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\x1BÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà^{}\\[~]|€";

export function sanitizeForGsm7(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...');
}

export function isGsm7(text: string): boolean {
  return [...text].every((ch) => GSM7_CHARS.includes(ch));
}

export function smsSegments(text: string): {
  segments: number;
  encoding: 'GSM-7' | 'Unicode';
  charCount: number;
  perPartLimit: number;
} {
  const chars = [...text];
  const len = chars.length;
  const gsm = isGsm7(text);
  const single = gsm ? 160 : 70;
  const multi = gsm ? 153 : 67;
  const segments = len === 0 ? 0 : len <= single ? 1 : Math.ceil(len / multi);
  return {
    segments,
    encoding: gsm ? 'GSM-7' : 'Unicode',
    charCount: len,
    perPartLimit: len <= single ? single : multi,
  };
}

export function renderSmsTemplate(
  body: string,
  vars: Record<string, string | undefined | null>
): { text: string; missing: string[] } {
  const missing: string[] = [];
  const text = body.replace(/\{(\w+)\}/g, (_m, key: string) => {
    const val = vars[key];
    if (val === undefined || val === null || String(val).trim() === '') {
      if (!missing.includes(key)) missing.push(key);
      return '';
    }
    return String(val);
  });
  return { text, missing };
}

