/**
 * Indian-system amount in words (English and Hindi) for whole rupees.
 * Prevents zero-entry mistakes on money inputs.
 */

const EN_ONES = [
  '', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  'seventeen', 'eighteen', 'nineteen',
];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function twoDigitsEn(n: number): string {
  if (n < 20) return EN_ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${EN_TENS[t]} ${EN_ONES[o]}` : EN_TENS[t];
}

function threeDigitsEn(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h && rem) return `${EN_ONES[h]} hundred ${twoDigitsEn(rem)}`;
  if (h) return `${EN_ONES[h]} hundred`;
  return twoDigitsEn(rem);
}

export function amountInWordsEn(rupees: number): string {
  const n = Math.floor(Math.abs(rupees));
  if (n === 0) return 'zero rupees';

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  const parts: string[] = [];
  if (crore) parts.push(`${amountInWordsEnRaw(crore)} crore`);
  if (lakh) parts.push(`${twoDigitsEn(lakh)} lakh`);
  if (thousand) parts.push(`${twoDigitsEn(thousand)} thousand`);
  if (rest) parts.push(threeDigitsEn(rest));

  const prefix = rupees < 0 ? 'minus ' : '';
  return `${prefix}${parts.join(' ')} ${n === 1 ? 'rupee' : 'rupees'}`;
}

function amountInWordsEnRaw(n: number): string {
  if (n < 1000) return threeDigitsEn(n);
  const lakh = Math.floor(n / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  const parts: string[] = [];
  if (lakh) parts.push(`${twoDigitsEn(lakh)} lakh`);
  if (thousand) parts.push(`${twoDigitsEn(thousand)} thousand`);
  if (rest) parts.push(threeDigitsEn(rest));
  return parts.join(' ');
}

const HI_NUMS: string[] = [
  'शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ',
  'दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस',
  'बीस', 'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस',
  'तीस', 'इकतीस', 'बत्तीस', 'तैंतीस', 'चौंतीस', 'पैंतीस', 'छत्तीस', 'सैंतीस', 'अड़तीस', 'उनतालीस',
  'चालीस', 'इकतालीस', 'बयालीस', 'तैंतालीस', 'चवालीस', 'पैंतालीस', 'छियालीस', 'सैंतालीस', 'अड़तालीस', 'उनचास',
  'पचास', 'इक्यावन', 'बावन', 'तिरेपन', 'चौवन', 'पचपन', 'छप्पन', 'सत्तावन', 'अट्ठावन', 'उनसठ',
  'साठ', 'इकसठ', 'बासठ', 'तिरेसठ', 'चौंसठ', 'पैंसठ', 'छियासठ', 'सड़सठ', 'अड़सठ', 'उनहत्तर',
  'सत्तर', 'इकहत्तर', 'बहत्तर', 'तिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छिहत्तर', 'सतहत्तर', 'अठहत्तर', 'उनासी',
  'अस्सी', 'इक्यासी', 'बयासी', 'तिरासी', 'चौरासी', 'पचासी', 'छियासी', 'सत्तासी', 'अट्ठासी', 'नवासी',
  'नब्बे', 'इक्यानवे', 'बानवे', 'तिरानवे', 'चौरानवे', 'पचानवे', 'छियानवे', 'सत्तानवे', 'अट्ठानवे', 'निन्यानवे',
];

function threeDigitsHi(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h && rem) return `${HI_NUMS[h]} सौ ${HI_NUMS[rem]}`;
  if (h) return `${HI_NUMS[h]} सौ`;
  return rem ? HI_NUMS[rem] : '';
}

export function amountInWordsHi(rupees: number): string {
  const n = Math.floor(Math.abs(rupees));
  if (n === 0) return 'शून्य रुपये';

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  const parts: string[] = [];
  if (crore) parts.push(`${HI_NUMS[crore] ?? threeDigitsHi(crore)} करोड़`);
  if (lakh) parts.push(`${HI_NUMS[lakh]} लाख`);
  if (thousand) parts.push(`${HI_NUMS[thousand]} हज़ार`);
  if (rest) parts.push(threeDigitsHi(rest));

  return `${parts.join(' ')} रुपये`;
}

export function amountInWords(rupees: number, lang: 'en' | 'hi' = 'en'): string {
  return lang === 'hi' ? amountInWordsHi(rupees) : amountInWordsEn(rupees);
}

