export interface EventTemplate {
  key: string;
  title: string;
  titleHi: string;
  dayOffset: number; // relative to Vivah date
  startHour: number;
  startMinute: number;
  durationMinutes: number;
  color: string;
  checklist: string[];
}

export const BIHAR_EVENT_TEMPLATES: EventTemplate[] = [
  {
    key: 'barchhekai',
    title: 'Barchhekai / Sagai',
    titleHi: 'बरछेकाई / सगाई',
    dayOffset: -15,
    startHour: 11,
    startMinute: 0,
    durationMinutes: 180,
    color: '#D97706',
    checklist: ['Sweets & fruits basket', 'Clothes & shagun', 'Guest seating'],
  },
  {
    key: 'tilak',
    title: 'Tilak',
    titleHi: 'तिलक',
    dayOffset: -4,
    startHour: 16,
    startMinute: 0,
    durationMinutes: 240,
    color: '#DC2626',
    checklist: ['Tilak thali & samagri', 'Sweets & gift packs', 'Tent & seating', 'Dinner arrangement'],
  },
  {
    key: 'haldi',
    title: 'Haldi',
    titleHi: 'हल्दी',
    dayOffset: -2,
    startHour: 10,
    startMinute: 0,
    durationMinutes: 180,
    color: '#EAB308',
    checklist: ['Fresh turmeric paste', 'Yellow outfits', 'Marigold flowers', 'Dhol / music'],
  },
  {
    key: 'matkor',
    title: 'Matkor',
    titleHi: 'मटकोर',
    dayOffset: -2,
    startHour: 17,
    startMinute: 0,
    durationMinutes: 150,
    color: '#B45309',
    checklist: ['Kudal & basket', 'Pooja samagri', 'Folk songs group'],
  },
  {
    key: 'mehendi',
    title: 'Mehendi',
    titleHi: 'मेहंदी',
    dayOffset: -1,
    startHour: 14,
    startMinute: 0,
    durationMinutes: 240,
    color: '#16A34A',
    checklist: ['Mehendi artists', 'Cones & oil', 'Seating cushions', 'Snacks & chai'],
  },
  {
    key: 'sangeet',
    title: 'Sangeet',
    titleHi: 'संगीत',
    dayOffset: -1,
    startHour: 19,
    startMinute: 30,
    durationMinutes: 210,
    color: '#9333EA',
    checklist: ['DJ & sound check', 'Stage lighting', 'Playlist ready', 'Dinner'],
  },
  {
    key: 'parchhan',
    title: 'Parchhan / Dwar Puja',
    titleHi: 'परछन / द्वार पूजा',
    dayOffset: 0,
    startHour: 19,
    startMinute: 0,
    durationMinutes: 90,
    color: '#C2410C',
    checklist: ['Aarti thali', 'Welcome garlands', 'Baraat welcome drinks'],
  },
  {
    key: 'jaimala',
    title: 'Jaimala',
    titleHi: 'जयमाला',
    dayOffset: 0,
    startHour: 20,
    startMinute: 30,
    durationMinutes: 90,
    color: '#E11D48',
    checklist: ['Varmala garlands', 'Stage flowers', 'Photographer ready'],
  },
  {
    key: 'vivah',
    title: 'Vivah (Phere & Sindoor Daan)',
    titleHi: 'विवाह (फेरे व सिंदूर दान)',
    dayOffset: 0,
    startHour: 22,
    startMinute: 30,
    durationMinutes: 300,
    color: '#9F1239',
    checklist: ['Mandap setup', 'Pandit ji samagri', 'Gathbandhan cloth', 'Sindoor & mangalsutra'],
  },
  {
    key: 'kohbar',
    title: 'Kohbar',
    titleHi: 'कोहबर',
    dayOffset: 1,
    startHour: 8,
    startMinute: 0,
    durationMinutes: 90,
    color: '#DB2777',
    checklist: ['Kohbar room decor', 'Sweets & milk', 'Family elders'],
  },
  {
    key: 'bidai',
    title: 'Bidai',
    titleHi: 'विदाई',
    dayOffset: 1,
    startHour: 10,
    startMinute: 30,
    durationMinutes: 120,
    color: '#4F46E5',
    checklist: ['Decorated car', 'Travel snacks & gifts', 'Luggage check'],
  },
  {
    key: 'chauthari',
    title: 'Chauthari',
    titleHi: 'चौथारी',
    dayOffset: 3,
    startHour: 12,
    startMinute: 0,
    durationMinutes: 180,
    color: '#0D9488',
    checklist: ['Family lunch', 'Chauthari gifts', 'Return transport'],
  },
];

export interface DefaultCategory {
  name: string;
  nameHi: string;
  icon: string;
}

export const DEFAULT_EXPENSE_CATEGORIES: DefaultCategory[] = [
  { name: 'Tent & Decoration', nameHi: 'टेंट और सजावट', icon: 'tent' },
  { name: 'Catering (Halwai)', nameHi: 'खान-पान (हलवाई)', icon: 'silverware-fork-knife' },
  { name: 'Band & DJ', nameHi: 'बैंड और डीजे', icon: 'music' },
  { name: 'Photo & Video', nameHi: 'फोटो और वीडियो', icon: 'camera' },
  { name: 'Jewellery', nameHi: 'आभूषण', icon: 'diamond-stone' },
  { name: 'Clothes', nameHi: 'कपड़े', icon: 'hanger' },
  { name: 'Pooja & Samagri', nameHi: 'पूजा और सामग्री', icon: 'fire' },
  { name: 'Transport', nameHi: 'यातायात', icon: 'car' },
  { name: 'Gifts', nameHi: 'उपहार', icon: 'gift' },
  { name: 'Venue & Stay', nameHi: 'स्थान और ठहराव', icon: 'home-city' },
  { name: 'Miscellaneous', nameHi: 'अन्य खर्च', icon: 'dots-horizontal-circle' },
];

export interface DefaultSmsTemplate {
  name: string;
  body: string;
}

export const DEFAULT_SMS_TEMPLATES: DefaultSmsTemplate[] = [
  {
    name: 'Invitation (English)',
    body: 'Namaste {name} ji, {host} cordially invites you to {event} on {date} at {time}, {venue}. Map: {map}',
  },
  {
    name: 'निमंत्रण (हिंदी)',
    body: 'नमस्ते {name} जी, {host} की ओर से आपको {event} ({date}, {time}) में सादर आमंत्रण है। स्थान: {venue}',
  },
  {
    name: 'Reminder (English)',
    body: 'Reminder: {event} starts on {date} at {time} at {venue}. Looking forward to seeing you! - {host}',
  },
  {
    name: 'Time Change (English)',
    body: 'Update from {host}: {event} timing has changed to {date} at {time}. Venue: {venue}.',
  },
  {
    name: 'Vendor Timing (English)',
    body: 'Namaste {name} ji, please reach {venue} for {event} on {date} by {time}. Contact {host}.',
  },
  {
    name: 'Thank You (English)',
    body: 'Thank you {name} ji for gracing our wedding celebrations with your presence and blessings. - {host}',
  },
];

export interface EventSmsPreset {
  key: string;
  label: string;
  body: string;
}

export const EVENT_SMS_PRESETS: Record<string, EventSmsPreset[]> = {
  haldi: [
    {
      key: 'haldi_en',
      label: 'Haldi Invite (EN)',
      body: 'Namaste {name} ji! Join us for joyful Haldi celebrations on {date} at {time}, {venue}. Please wear yellow! - {host}',
    },
    {
      key: 'haldi_hi',
      label: 'हल्दी निमंत्रण (HI)',
      body: 'नमस्ते {name} जी! हल्दी की रस्म में {date} को {time} बजे {venue} पर सपरिवार पधारें। पीले वस्त्र पहनकर आएं। - {host}',
    },
  ],
  mehendi: [
    {
      key: 'mehendi_en',
      label: 'Mehendi Invite (EN)',
      body: 'Namaste {name} ji! You are warmly invited to Mehendi on {date} at {time}, {venue}. - {host}',
    },
    {
      key: 'mehendi_hi',
      label: 'मेहंदी निमंत्रण (HI)',
      body: 'नमस्ते {name} जी! मेहंदी समारोह में {date} को {time} बजे {venue} पर आपका सादर स्वागत है। - {host}',
    },
  ],
  sangeet: [
    {
      key: 'sangeet_en',
      label: 'Sangeet Night (EN)',
      body: 'Namaste {name} ji! Get ready for music, dance & dinner at Sangeet on {date} at {time}, {venue}. - {host}',
    },
    {
      key: 'sangeet_hi',
      label: 'संगीत संध्या (HI)',
      body: 'नमस्ते {name} जी! संगीत संध्या और प्रीतिभोज में {date} को {time} बजे {venue} पर जरूर पधारें। - {host}',
    },
  ],
  tilak: [
    {
      key: 'tilak_en',
      label: 'Tilak Invite (EN)',
      body: 'Namaste {name} ji, {host} cordially invites you to Tilak ceremony on {date} at {time}, {venue}.',
    },
    {
      key: 'tilak_hi',
      label: 'तिलक निमंत्रण (HI)',
      body: 'नमस्ते {name} जी, {host} की ओर से तिलक समारोह ({date}, {time}) में पधारने का सादर निमंत्रण है। स्थान: {venue}',
    },
  ],
  vivah: [
    {
      key: 'vivah_en',
      label: 'Shubh Vivah (EN)',
      body: 'Namaste {name} ji, {host} requests the honour of your presence at Shubh Vivah on {date} at {time}, {venue}. Map: {map}',
    },
    {
      key: 'vivah_hi',
      label: 'शुभ विवाह (HI)',
      body: 'नमस्ते {name} जी, {host} की ओर से शुभ विवाह ({date}, {time}) में वर-वधू को आशीर्वाद देने हेतु सपरिवार पधारें। स्थान: {venue}',
    },
  ],
  bidai: [
    {
      key: 'bidai_en',
      label: 'Bidai / Chauthari (EN)',
      body: 'Namaste {name} ji, {event} is scheduled on {date} at {time} at {venue}. - {host}',
    },
    {
      key: 'bidai_hi',
      label: 'विदाई / चौथारी (HI)',
      body: 'नमस्ते {name} जी, {event} की रस्म {date} को {time} बजे {venue} पर होगी। - {host}',
    },
  ],
};

export function getEventSmsPresets(
  title?: string | null,
  templateKey?: string | null
): EventSmsPreset[] {
  const hay = `${templateKey ?? ''} ${title ?? ''}`.toLowerCase();
  if (hay.includes('haldi') || hay.includes('हल्दी') || hay.includes('matkor')) {
    return EVENT_SMS_PRESETS.haldi;
  }
  if (hay.includes('mehendi') || hay.includes('mehndi') || hay.includes('मेहंदी')) {
    return EVENT_SMS_PRESETS.mehendi;
  }
  if (hay.includes('sangeet') || hay.includes('संगीत')) {
    return EVENT_SMS_PRESETS.sangeet;
  }
  if (hay.includes('tilak') || hay.includes('तिलक') || hay.includes('barchhekai') || hay.includes('sagai')) {
    return EVENT_SMS_PRESETS.tilak;
  }
  if (hay.includes('vivah') || hay.includes('विवाह') || hay.includes('jaimala') || hay.includes('parchhan')) {
    return EVENT_SMS_PRESETS.vivah;
  }
  if (hay.includes('bidai') || hay.includes('विदाई') || hay.includes('kohbar') || hay.includes('chauthari')) {
    return EVENT_SMS_PRESETS.bidai;
  }
  return [];
}

