# Vivah Manager (विवाह मैनेजर)

Offline-first React Native + Expo mobile app for managing North Indian / Bihar weddings—rituals, expenses, guests, Vyavhar (Nyota) register, groceries, vendors, tasks, and local SIM bulk SMS.

## Screenshots

| Today Dashboard | Day-Wise Events | Ritual Sub-Events & Checklist | Expenses & Budget |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/home.png" width="210" alt="Today Dashboard" /> | <img src="docs/screenshots/events.png" width="210" alt="Day-Wise Events & Timeline" /> | <img src="docs/screenshots/event-checklist.png" width="210" alt="Ritual Sub-Events & Action Items Readiness" /> | <img src="docs/screenshots/expenses.png" width="210" alt="Expenses & Budget" /> |

| Guests & Stay | More Wedding Tools | Offline Backup & Export | Bilingual Setup |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/guests.png" width="210" alt="Guests & Stay Management" /> | <img src="docs/screenshots/more-tools.png" width="210" alt="More Tools" /> | <img src="docs/screenshots/export-backup.png" width="210" alt="Excel, PDF & Backup Export" /> | <img src="docs/screenshots/onboarding.png" width="210" alt="Hindi & English Onboarding" /> |

## Features

- **Offline-First SQLite + Drizzle ORM**: All data lives locally on the phone (`WAL` mode, ULID IDs, 30-day soft-delete Trash recovery, `.wmbackup` zip backup & restore, auto-backup + 7-day nudge).
- **Events & Timeline**: Timeline list, Google Calendar-style Day Grid with 15-minute drag & drop rescheduling, Month Calendar, Bihar ritual templates, checklists, and local notifications.
- **Expenses & Budget**: Commitments, partial/advance payments, receipt photos, Indian-grouped `MoneyInput` with Hindi/English amount-in-words, interactive SVG charts (Donut, Committed vs Paid, Payment Mode), and customizable categories.
- **Guests & Stay**: Ladki/Ladka/Both side mode, Phone Contacts import, Bulk Paste & One-Tap Copy, physical Card & Arrived tracking, and Stay room capacity management.
- **Vyavhar / Nyota Register**: Rapid entry, person ledger, return list, and optional PIN/Biometric lock.
- **Grocery, Vendors & Tasks**: Scaling lists, WhatsApp share, vendor Call/WhatsApp & Contacts import, editable service types, and 9 AM overdue reminders.
- **Local SIM Bulk SMS**: Predefined Hindi/English templates per ritual, GSM-7/Unicode segment counter, native Android `DirectSmsModule` (`SmsManager`), and SIM composer fallback.
- **Extra Tools**: Digital Nimantran Patrika PDF generator, Baraat/Vidai Vehicle & Driver tracker, Excel/CSV export & import, Bluetooth sync, and 4 festive color palettes (Light, Dark & System Default) with sacred artwork.

## Tech Stack

- **App**: React Native `0.88` + Expo SDK `58` + TypeScript
- **Navigation**: `expo-router` (`NativeTabs` + `Stack`)
- **Database**: `expo-sqlite` + `drizzle-orm`
- **State & Validation**: `zustand`, `zod`, `i18next` (Hindi + English)
- **Charts & Art**: `react-native-svg`

## Getting Started

```bash
npm install --legacy-peer-deps
npx tsc --noEmit
npm test
npx expo start
```

### Build Android APK (EAS)

```bash
npx eas-cli@latest build --profile preview --platform android
```

## Developer

**Sunny Sahsi** — Full Stack & Systems Engineer  
Portfolio: [sunnysahsi.com](https://sunnysahsi.com) • GitHub: [@sahsisunny](https://github.com/sahsisunny)

