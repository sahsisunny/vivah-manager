/**
 * Indian mobile number normalization & validation.
 * Strips spaces, hyphens, +91, leading 0.
 * Valid Indian mobile: 10 digits starting with 6-9.
 */
export function normalizeIndianPhone(raw: string | null | undefined): {
  normalized: string;
  isValid: boolean;
} {
  if (!raw) return { normalized: '', isValid: false };
  let digits = raw.replace(/[\s\-().]/g, '');
  if (digits.startsWith('+91')) digits = digits.slice(3);
  else if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);

  const isValid = /^[6-9]\d{9}$/.test(digits);
  return { normalized: digits, isValid };
}

export function formatPhoneDisplay(phone: string | null | undefined): string {
  if (!phone) return '';
  const { normalized, isValid } = normalizeIndianPhone(phone);
  if (!isValid) return phone;
  return `+91 ${normalized.slice(0, 5)} ${normalized.slice(5)}`;
}

