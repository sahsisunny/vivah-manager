import { printHtmlToPdf } from '@/adapters/files';
import { MotifId } from '@/theme/palettes';
import { formatDateFull, formatDateShort, formatTime } from '@/utils/dates';

export interface InvitationRitualItem {
  title: string;
  titleHi?: string | null;
  startAt: number;
  venueName?: string | null;
}

export interface GenerateInvitationPdfParams {
  lang: 'hi' | 'en';
  motifId?: MotifId;
  primaryColor?: string;
  accentColor?: string;
  backgroundColor?: string;
  brideName?: string | null;
  groomName?: string | null;
  brideFamily?: string | null;
  groomFamily?: string | null;
  mySide?: 'ladki' | 'ladka';
  vivahDate?: number | null;
  customMessage?: string;
  rituals: InvitationRitualItem[];
  venueName?: string | null;
  venueAddress?: string | null;
  mapUrl?: string | null;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildHeaderSvg(
  motifId: MotifId,
  primary: string,
  accent: string
): string {
  if (motifId === 'radha_krishna') {
    return `
      <svg width="78" height="78" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
        <circle cx="60" cy="60" r="54" fill="none" stroke="${accent}" stroke-width="1.5" stroke-dasharray="4 4" opacity="0.65"/>
        <circle cx="60" cy="60" r="46" fill="none" stroke="${primary}" stroke-width="1" opacity="0.4"/>
        <!-- Mor Pankh & Bansuri -->
        <path d="M62 56 C67 34, 78 20, 92 16" fill="none" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>
        <ellipse cx="86" cy="22" rx="9" ry="14" transform="rotate(32 86 22)" fill="none" stroke="${primary}" stroke-width="2"/>
        <ellipse cx="86" cy="22" rx="4.5" ry="7" transform="rotate(32 86 22)" fill="none" stroke="${accent}" stroke-width="1.6"/>
        <circle cx="86" cy="22" r="2.2" fill="${primary}"/>
        <path d="M24 72 L96 52" stroke="${accent}" stroke-width="3.2" stroke-linecap="round"/>
        <circle cx="46" cy="66" r="1.8" fill="#FFF"/>
        <circle cx="56" cy="63.3" r="1.8" fill="#FFF"/>
        <circle cx="66" cy="60.6" r="1.8" fill="#FFF"/>
        <path d="M36 90 Q60 80 84 90" fill="none" stroke="${primary}" stroke-width="1.8" stroke-linecap="round"/>
      </svg>
    `;
  }

  if (motifId === 'mandala') {
    return `
      <svg width="78" height="78" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
        <circle cx="60" cy="60" r="52" fill="none" stroke="${accent}" stroke-width="1.5" stroke-dasharray="3 4"/>
        <circle cx="60" cy="60" r="38" fill="none" stroke="${primary}" stroke-width="1.8"/>
        <circle cx="60" cy="60" r="20" fill="none" stroke="${accent}" stroke-width="1.6"/>
        <circle cx="60" cy="60" r="5" fill="${primary}"/>
        <path d="M60 8 L60 112 M8 60 L112 60 M23 23 L97 97 M97 23 L23 97" stroke="${primary}" stroke-width="1.2" opacity="0.5"/>
      </svg>
    `;
  }

  if (motifId === 'none') {
    return '';
  }

  // Default: Shree Ganesh
  return `
    <svg width="78" height="78" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <circle cx="60" cy="60" r="54" fill="none" stroke="${accent}" stroke-width="1.5" stroke-dasharray="4 4" opacity="0.65"/>
      <circle cx="60" cy="60" r="46" fill="none" stroke="${primary}" stroke-width="1" opacity="0.35"/>
      <g fill="none" stroke="${primary}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M48 32 L60 16 L72 32"/>
        <path d="M52 32 C56 25, 64 25, 68 32"/>
        <circle cx="60" cy="14" r="2.2" fill="${accent}" stroke="none"/>
        <path d="M60 35 L60 41" stroke="${accent}" stroke-width="2"/>
        <circle cx="60" cy="44" r="1.5" fill="${accent}" stroke="none"/>
        <path d="M46 39 C34 34, 24 44, 28 58 C30 66, 38 70, 44 65"/>
        <path d="M74 39 C86 34, 96 44, 92 58 C90 66, 82 70, 76 65"/>
        <path d="M50 47 Q53 45 56 47"/>
        <path d="M64 47 Q67 45 70 47"/>
        <path d="M57 50 C56 60, 54 70, 60 76 C66 80, 74 75, 72 69 C70 66, 66 67, 67 70"/>
        <path d="M36 92 Q48 84 60 92 Q72 84 84 92"/>
        <path d="M30 97 Q60 104 90 97" stroke="${accent}" stroke-width="2"/>
      </g>
    </svg>
  `;
}

export function buildInvitationHtml(params: GenerateInvitationPdfParams): string {
  const isHi = params.lang === 'hi';
  const primary = params.primaryColor ?? '#9F1239';
  const accent = params.accentColor ?? '#D97706';
  const bg = params.backgroundColor ?? '#FFFBF5';
  const motifId = params.motifId ?? 'ganesh';

  const bride = escapeHtml(params.brideName?.trim() || (isHi ? 'वधू' : 'Bride'));
  const groom = escapeHtml(params.groomName?.trim() || (isHi ? 'वर' : 'Groom'));
  const brideFamily = params.brideFamily?.trim() ? escapeHtml(params.brideFamily.trim()) : '';
  const groomFamily = params.groomFamily?.trim() ? escapeHtml(params.groomFamily.trim()) : '';

  const invocation =
    motifId === 'radha_krishna'
      ? isHi
        ? '॥ श्री राधाकृष्णाय नमः ॥'
        : '॥ Shree Radha Krishnaya Namah ॥'
      : isHi
      ? '॥ श्री गणेशाय नमः ॥'
      : '॥ Shree Ganeshaya Namah ॥';

  const titleText = isHi ? 'शुभ विवाह निमंत्रण पत्रिका' : 'Shubh Vivah Nimantran Patrika';
  const vivahDateText = params.vivahDate
    ? formatDateFull(params.vivahDate)
    : isHi
    ? 'तिथि शीघ्र घोषित'
    : 'Date To Be Announced';

  const defaultMessage = isHi
    ? 'ईश्वर की असीम कृपा से हमारे परिवार में आयोजित इस पावन शुभ विवाह समारोह में सपरिवार पधारकर वर-वधू को स्नेह एवं आशीर्वाद प्रदान करने की कृपा करें।'
    : 'With the blessings of Almighty and elders, we cordially invite you and your family to grace the auspicious wedding ceremony and bless the couple.';

  const messageText = escapeHtml(params.customMessage?.trim() || defaultMessage);

  const svgHeader = buildHeaderSvg(motifId, primary, accent);

  const ritualRowsHtml = params.rituals
    .map((r) => {
      const rName = escapeHtml(
        isHi ? r.titleHi?.trim() || r.title : r.title
      );
      const rDate = escapeHtml(formatDateShort(r.startAt));
      const rTime = escapeHtml(formatTime(r.startAt));
      const rVenue = escapeHtml(r.venueName?.trim() || params.venueName?.trim() || '—');
      return `
        <tr>
          <td class="ritual-name">${rName}</td>
          <td>${rDate}</td>
          <td>${rTime}</td>
          <td>${rVenue}</td>
        </tr>
      `;
    })
    .join('');

  const venueNameText = params.venueName?.trim() ? escapeHtml(params.venueName.trim()) : '';
  const venueAddrText = params.venueAddress?.trim() ? escapeHtml(params.venueAddress.trim()) : '';
  const mapUrlSafe = params.mapUrl?.trim() ? escapeHtml(params.mapUrl.trim()) : '';

  const coupleFirst = params.mySide === 'ladka' ? groom : bride;
  const coupleSecond = params.mySide === 'ladka' ? bride : groom;
  const familyFirst = params.mySide === 'ladka' ? groomFamily : brideFamily;
  const familySecond = params.mySide === 'ladka' ? brideFamily : groomFamily;
  const relationFirst =
    params.mySide === 'ladka'
      ? isHi
        ? 'सुपुत्र:'
        : 'S/o'
      : isHi
      ? 'सुपुत्री:'
      : 'D/o';
  const relationSecond =
    params.mySide === 'ladka'
      ? isHi
        ? 'सुपुत्री:'
        : 'D/o'
      : isHi
      ? 'सुपुत्र:'
      : 'S/o';

  return `<!DOCTYPE html>
<html lang="${isHi ? 'hi' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    @page {
      size: A4 portrait;
      margin: 18px;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      padding: 12px;
      background-color: ${bg};
      color: #1C1917;
      font-family: 'Noto Sans Devanagari', 'Kohinoor Devanagari', 'Devanagari Sangam MN', Georgia, serif;
    }
    .outer-frame {
      border: 3px double ${accent};
      border-radius: 18px;
      padding: 10px;
      background: ${bg};
    }
    .inner-frame {
      border: 1.5px solid ${primary};
      border-radius: 12px;
      padding: 26px 24px;
      text-align: center;
      background: #FFFFFF;
    }
    .invocation {
      font-size: 13px;
      font-weight: 700;
      color: ${accent};
      letter-spacing: 0.8px;
      margin-bottom: 10px;
    }
    .svg-wrap {
      margin: 4px auto 8px;
    }
    .patrika-title {
      font-size: 22px;
      font-weight: 800;
      color: ${primary};
      margin: 6px 0 4px;
      letter-spacing: 0.4px;
    }
    .divider {
      width: 140px;
      height: 2px;
      background: linear-gradient(90deg, transparent, ${accent}, transparent);
      margin: 12px auto 16px;
    }
    .blessing {
      font-size: 13.5px;
      line-height: 1.7;
      color: #44403C;
      max-width: 520px;
      margin: 0 auto 20px;
    }
    .couple-box {
      background: ${bg};
      border: 1px solid ${accent}55;
      border-radius: 14px;
      padding: 18px 16px;
      margin: 0 auto 18px;
    }
    .person-name {
      font-size: 26px;
      font-weight: 800;
      color: ${primary};
      margin: 0;
    }
    .family-line {
      font-size: 12.5px;
      color: #57534E;
      margin: 3px 0 0;
    }
    .weds-badge {
      display: inline-block;
      margin: 10px 0;
      padding: 4px 16px;
      border-radius: 999px;
      background: ${accent}22;
      color: ${accent};
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 1px;
    }
    .date-banner {
      display: inline-block;
      padding: 8px 20px;
      border-radius: 999px;
      background: ${primary};
      color: #FFFFFF;
      font-size: 14px;
      font-weight: 700;
      margin-bottom: 20px;
    }
    .section-heading {
      font-size: 15px;
      font-weight: 800;
      color: ${primary};
      margin: 14px 0 10px;
      text-transform: uppercase;
      letter-spacing: 0.6px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 0 auto 18px;
      font-size: 12.5px;
      text-align: left;
    }
    th {
      background: ${primary}14;
      color: ${primary};
      font-weight: 700;
      padding: 9px 10px;
      border-bottom: 1.5px solid ${primary}44;
    }
    td {
      padding: 8px 10px;
      border-bottom: 1px solid #EDE4D8;
      color: #292524;
    }
    .ritual-name {
      font-weight: 700;
      color: #1C1917;
    }
    .venue-box {
      background: ${bg};
      border: 1px dashed ${primary}66;
      border-radius: 12px;
      padding: 14px 16px;
      margin-top: 8px;
    }
    .venue-name {
      font-size: 15px;
      font-weight: 700;
      color: #1C1917;
      margin: 0 0 4px;
    }
    .venue-addr {
      font-size: 12.5px;
      color: #57534E;
      margin: 0 0 8px;
    }
    .map-link {
      display: inline-block;
      color: ${primary};
      font-size: 12.5px;
      font-weight: 700;
      text-decoration: underline;
    }
    .footer-note {
      margin-top: 20px;
      font-size: 12px;
      color: #78716C;
      font-style: italic;
    }
  </style>
</head>
<body>
  <div class="outer-frame">
    <div class="inner-frame">
      <div class="invocation">${invocation}</div>
      ${svgHeader ? `<div class="svg-wrap">${svgHeader}</div>` : ''}
      <div class="patrika-title">${titleText}</div>
      <div class="divider"></div>
      <p class="blessing">${messageText}</p>

      <div class="couple-box">
        <p class="person-name">${coupleFirst}</p>
        ${
          familyFirst
            ? `<p class="family-line">${relationFirst} ${familyFirst}</p>`
            : ''
        }
        <div class="weds-badge">${isHi ? 'संग' : 'WEDS'}</div>
        <p class="person-name">${coupleSecond}</p>
        ${
          familySecond
            ? `<p class="family-line">${relationSecond} ${familySecond}</p>`
            : ''
        }
      </div>

      <div class="date-banner">
        ${isHi ? 'शुभ विवाह तिथि:' : 'Vivah Date:'} ${escapeHtml(vivahDateText)}
      </div>

      ${
        params.rituals.length > 0
          ? `
        <div class="section-heading">${isHi ? 'मांगलिक कार्यक्रम' : 'Wedding Schedule & Rituals'}</div>
        <table>
          <thead>
            <tr>
              <th>${isHi ? 'संस्कार / कार्यक्रम' : 'Ritual'}</th>
              <th>${isHi ? 'दिनांक' : 'Date'}</th>
              <th>${isHi ? 'समय' : 'Time'}</th>
              <th>${isHi ? 'स्थान' : 'Venue'}</th>
            </tr>
          </thead>
          <tbody>
            ${ritualRowsHtml}
          </tbody>
        </table>
      `
          : ''
      }

      ${
        venueNameText || venueAddrText || mapUrlSafe
          ? `
        <div class="venue-box">
          <div class="section-heading" style="margin-top:0;">${isHi ? 'विवाह स्थल' : 'Wedding Venue'}</div>
          ${venueNameText ? `<p class="venue-name">${venueNameText}</p>` : ''}
          ${venueAddrText ? `<p class="venue-addr">${venueAddrText}</p>` : ''}
          ${
            mapUrlSafe
              ? `<a class="map-link" href="${mapUrlSafe}">${
                  isHi ? '📍 Google Maps पर लोकेशन देखें' : '📍 Open Location in Google Maps'
                }</a>`
              : ''
          }
        </div>
      `
          : ''
      }

      <div class="footer-note">
        ${
          isHi
            ? 'दर्शनाभिलाषी: समस्त परिवार एवं स्नेहीजन'
            : 'With Warm Regards: Entire Family & Well-Wishers'
        }
      </div>
    </div>
  </div>
</body>
</html>`;
}

export async function generateInvitationPdf(
  params: GenerateInvitationPdfParams
): Promise<string> {
  const html = buildInvitationHtml(params);
  return printHtmlToPdf(html);
}
