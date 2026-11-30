/// <reference types="jest" />
import {
  formatIndianNumber,
  formatRupees,
  parseRupeesToPaise,
  computeExpenseSummary,
} from '../utils/money';
import { amountInWordsEn, amountInWordsHi } from '../utils/amountInWords';
import { normalizeIndianPhone } from '../utils/phone';
import { renderSmsTemplate, smsSegments, sanitizeForGsm7 } from '../utils/sms';
import { ulid } from '../utils/ids';

describe('Money & Indian Formatting', () => {
  test('formats Indian numbers with lakh/crore grouping', () => {
    expect(formatIndianNumber(500)).toBe('500');
    expect(formatIndianNumber(1250)).toBe('1,250');
    expect(formatIndianNumber(125000)).toBe('1,25,000');
    expect(formatIndianNumber(12500000)).toBe('1,25,00,000');
  });

  test('formats paise to rupees', () => {
    expect(formatRupees(12500000)).toBe('₹1,25,000');
    expect(formatRupees(5050, { showPaise: true })).toBe('₹50.50');
  });

  test('parses rupee strings to integer paise', () => {
    expect(parseRupeesToPaise('₹1,25,000')).toBe(12500000);
    expect(parseRupeesToPaise('500.50')).toBe(50050);
    expect(parseRupeesToPaise('abc')).toBeNull();
  });

  test('computes expense summary and status accurately', () => {
    expect(computeExpenseSummary(10000, [])).toEqual({
      paidPaise: 0,
      balancePaise: 10000,
      status: 'unpaid',
    });
    expect(computeExpenseSummary(10000, [{ amountPaise: 4000 }])).toEqual({
      paidPaise: 4000,
      balancePaise: 6000,
      status: 'partial',
    });
    expect(computeExpenseSummary(10000, [{ amountPaise: 4000 }, { amountPaise: 6000 }])).toEqual({
      paidPaise: 10000,
      balancePaise: 0,
      status: 'paid',
    });
    expect(computeExpenseSummary(10000, [{ amountPaise: 12000 }])).toEqual({
      paidPaise: 12000,
      balancePaise: -2000,
      status: 'overpaid',
    });
  });
});

describe('Amount in Words', () => {
  test('English Indian system', () => {
    expect(amountInWordsEn(0)).toBe('zero rupees');
    expect(amountInWordsEn(125000)).toBe('one lakh twenty five thousand rupees');
    expect(amountInWordsEn(10000000)).toBe('one crore rupees');
  });

  test('Hindi Indian system', () => {
    expect(amountInWordsHi(0)).toBe('शून्य रुपये');
    expect(amountInWordsHi(125000)).toBe('एक लाख पच्चीस हज़ार रुपये');
  });
});

describe('Indian Phone Normalization', () => {
  test('strips +91, spaces, and leading 0', () => {
    expect(normalizeIndianPhone('+91 98765 43210')).toEqual({
      normalized: '9876543210',
      isValid: true,
    });
    expect(normalizeIndianPhone('09876543210')).toEqual({
      normalized: '9876543210',
      isValid: true,
    });
    expect(normalizeIndianPhone('12345')).toEqual({
      normalized: '12345',
      isValid: false,
    });
  });
});

describe('SMS Rendering & Segment Counter', () => {
  test('detects missing placeholders strictly', () => {
    const res = renderSmsTemplate('Hi {name}, welcome to {event} at {venue}', {
      name: 'Ramesh',
      event: 'Haldi',
      venue: '',
    });
    expect(res.missing).toEqual(['venue']);
  });

  test('counts GSM-7 vs Unicode segments', () => {
    const gsm = smsSegments('Namaste Ramesh ji, welcome to Vivah.');
    expect(gsm.encoding).toBe('GSM-7');
    expect(gsm.segments).toBe(1);

    const hindi = smsSegments('नमस्ते रमेश जी, विवाह में आपका स्वागत है। '.repeat(3));
    expect(hindi.encoding).toBe('Unicode');
    expect(hindi.segments).toBeGreaterThan(1);

    expect(sanitizeForGsm7('“Hello” — world')).toBe('"Hello" - world');
  });
});

describe('ULID Generator', () => {
  test('generates unique 26-char sortable IDs', () => {
    const a = ulid(1700000000000);
    const b = ulid(1700000000001);
    expect(a).toHaveLength(26);
    expect(b).toHaveLength(26);
    expect(a < b).toBe(true);
  });
});

