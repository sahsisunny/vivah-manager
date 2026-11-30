# Wedding Manager App – Low-Level Design

*Offline Android app for managing Bihar / North Indian weddings. Draft v1.0, 30 Nov 2026.*

## 1. Overview

**Goal:** one offline app where a family can plan every ritual event, track every rupee, manage guests and the Vyavhar (Nyota) register, and message guests by SMS, all without internet.

**Design principles**

- Offline-first: no backend, no login. All data lives in SQLite on the phone.
- Never lose data: soft delete, auto backups, and a restore option.
- Family-friendly: Hindi + English, big buttons, little typing, amount-in-words under every money field.
- Simple first: events and expenses must work perfectly before anything else.

**Out of scope for v1:** cloud sync, user accounts, online payments, iOS build.

## 2. Tech Stack

| Area | Choice | Reason |
| --- | --- | --- |
| App | React Native + Expo (dev build, TypeScript) | Same skills as React/TS; native modules possible for SMS |
| Navigation | expo-router | File-based routing, deep links from notifications |
| Database | expo-sqlite + Drizzle ORM | Typed queries and migrations |
| UI state | Zustand | SQLite stays the source of truth |
| Forms | react-hook-form + zod | Validation shared across screens |
| i18n | i18next + expo-localization | Hindi and English |
| Dates | date-fns | Small, tree-shakable |
| Reminders | expo-notifications | Local scheduled notifications, work offline |
| Files | expo-file-system, expo-sharing, expo-document-picker | Export, import, backup |
| Excel | SheetJS (xlsx) | Read and write .xlsx and .csv |
| PDF | expo-print | HTML to PDF |
| SMS | react-native-get-sms-android (direct), expo-sms (fallback) | One-tap bulk send, or open the SMS app |
| Security | expo-local-authentication, expo-secure-store | PIN and biometric lock |
| Images | expo-image-picker, expo-image-manipulator | Receipt photos |

## 3. Architecture

Layers, top to bottom:

1. **Screens and components:** UI only, no SQL.
2. **Hooks and stores:** screen state, form state, live queries.
3. **Services:** business rules (status calculation, balance, scheduling, SMS queue, import mapping).
4. **Repositories:** all Drizzle/SQL access, one repository per table group.
5. **Platform adapters:** notifications, SMS, file system, secure store. Wrapped behind interfaces so they can be mocked in tests.

```
src/
  app/                 # expo-router screens
    (tabs)/index.tsx   # Today / dashboard
    events/ expenses/ grocery/ guests/ vyavhar/ vendors/ tasks/ sms/ settings/
  db/
    schema.ts          # Drizzle tables
    migrations/
    seed/              # event templates, categories, sms templates
  repositories/
  services/
    eventService.ts  expenseService.ts  reminderService.ts
    smsQueue.ts  exportService.ts  importService.ts  backupService.ts
  adapters/            # notifications.ts sms.ts files.ts auth.ts
  i18n/                # en.json hi.json
  utils/               # money.ts dates.ts ids.ts amountInWords.ts
```

## 4. Global Conventions

- **IDs:** text ULIDs (sortable, unique across phones). This makes merging an imported bundle safe.
- **Money:** integer **paise** everywhere. Format with the Indian grouping (1,25,000). Never use floats for money.
- **Dates:** epoch milliseconds (UTC) in the database. Display in the device timezone (default Asia/Kolkata). All-day events keep a flag and ignore the time part.
- **Common columns on every table:** created\_at, updated\_at, deleted\_at (soft delete). Repositories set updated\_at automatically.
- **Trash:** deleted rows are hidden, restorable for 30 days, then purged on app start.
- **SQLite settings on open:** foreign\_keys = ON, journal\_mode = WAL. Schema version tracked with Drizzle migrations.
- **Errors:** services return a result object (ok or error code). The UI maps error codes to Hindi/English messages.
- **Validation:** one zod schema per entity, used by the form and again by the importer.

## 5. Data Model

```sql
CREATE TABLE wedding (
  id TEXT PRIMARY KEY, title TEXT NOT NULL,
  bride_name TEXT, groom_name TEXT, bride_family TEXT, groom_family TEXT,
  my_side TEXT CHECK (my_side IN ('ladki','ladka')) DEFAULT 'ladki',
  main_venue TEXT, vivah_date INTEGER, total_budget INTEGER DEFAULT 0,
  lang TEXT DEFAULT 'hi',
  created_at INTEGER, updated_at INTEGER, deleted_at INTEGER
);

CREATE TABLE member (            -- family helpers, no login
  id TEXT PRIMARY KEY, wedding_id TEXT REFERENCES wedding(id),
  name TEXT NOT NULL, phone TEXT, relation TEXT, is_owner INTEGER DEFAULT 0
);

CREATE TABLE event (
  id TEXT PRIMARY KEY, wedding_id TEXT REFERENCES wedding(id),
  template_key TEXT, title TEXT NOT NULL, title_hi TEXT,
  start_at INTEGER NOT NULL, end_at INTEGER NOT NULL, all_day INTEGER DEFAULT 0,
  venue_name TEXT, venue_address TEXT, map_url TEXT,
  muhurat_at INTEGER, muhurat_note TEXT,
  owner_member_id TEXT REFERENCES member(id),
  status TEXT DEFAULT 'planned',   -- planned | cancelled | done(manual)
  color TEXT, notes TEXT, sort_order INTEGER DEFAULT 0
);

CREATE TABLE event_checklist_item (
  id TEXT PRIMARY KEY, event_id TEXT REFERENCES event(id),
  title TEXT NOT NULL, is_done INTEGER DEFAULT 0,
  assignee_member_id TEXT, sort_order INTEGER DEFAULT 0
);

CREATE TABLE reminder (
  id TEXT PRIMARY KEY, event_id TEXT REFERENCES event(id),
  offset_minutes INTEGER NOT NULL, notify_at INTEGER, notification_id TEXT
);

CREATE TABLE expense_category (
  id TEXT PRIMARY KEY, wedding_id TEXT, name TEXT NOT NULL, name_hi TEXT,
  icon TEXT, budget_paise INTEGER DEFAULT 0, is_default INTEGER DEFAULT 0
);

CREATE TABLE vendor (
  id TEXT PRIMARY KEY, wedding_id TEXT, name TEXT NOT NULL, service_type TEXT,
  phone TEXT, alt_phone TEXT, address TEXT, rating INTEGER, notes TEXT
);

CREATE TABLE expense (
  id TEXT PRIMARY KEY, wedding_id TEXT, category_id TEXT REFERENCES expense_category(id),
  vendor_id TEXT REFERENCES vendor(id), event_id TEXT REFERENCES event(id),
  title TEXT NOT NULL, total_paise INTEGER NOT NULL CHECK (total_paise >= 0),
  due_on INTEGER, notes TEXT
);

CREATE TABLE payment (
  id TEXT PRIMARY KEY, expense_id TEXT REFERENCES expense(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  mode TEXT CHECK (mode IN ('cash','upi','cheque','bank','other')),
  paid_on INTEGER NOT NULL, paid_by_member_id TEXT,
  reference TEXT, note TEXT, receipt_path TEXT
);

CREATE TABLE grocery_list (
  id TEXT PRIMARY KEY, wedding_id TEXT, event_id TEXT, name TEXT NOT NULL,
  kind TEXT CHECK (kind IN ('catering','samagri','general'))
);

CREATE TABLE grocery_item (
  id TEXT PRIMARY KEY, list_id TEXT REFERENCES grocery_list(id),
  name TEXT NOT NULL, name_hi TEXT, qty REAL NOT NULL DEFAULT 1, unit TEXT,
  rate_paise INTEGER DEFAULT 0, status TEXT DEFAULT 'pending',  -- pending | bought
  assignee_member_id TEXT, vendor_id TEXT, notes TEXT
);

CREATE TABLE stay_unit (
  id TEXT PRIMARY KEY, wedding_id TEXT, name TEXT NOT NULL, location TEXT, capacity INTEGER
);

CREATE TABLE guest (
  id TEXT PRIMARY KEY, wedding_id TEXT, name TEXT NOT NULL, phone TEXT,
  relation TEXT, village TEXT, side TEXT CHECK (side IN ('ladki','ladka')),
  party_size INTEGER DEFAULT 1,
  rsvp TEXT DEFAULT 'pending',   -- pending | confirmed | declined
  stay_unit_id TEXT REFERENCES stay_unit(id), pickup_note TEXT, notes TEXT
);

CREATE TABLE guest_event (       -- which events a guest is invited to
  guest_id TEXT REFERENCES guest(id), event_id TEXT REFERENCES event(id),
  PRIMARY KEY (guest_id, event_id)
);

CREATE TABLE vyavhar_entry (
  id TEXT PRIMARY KEY, wedding_id TEXT, person_name TEXT NOT NULL, village TEXT,
  relation TEXT, phone TEXT,
  direction TEXT CHECK (direction IN ('received','given')),
  kind TEXT CHECK (kind IN ('cash','gift')), amount_paise INTEGER DEFAULT 0,
  gift_desc TEXT, entry_date INTEGER, event_id TEXT,
  is_settled INTEGER DEFAULT 0, notes TEXT
);

CREATE TABLE task (
  id TEXT PRIMARY KEY, wedding_id TEXT, title TEXT NOT NULL, notes TEXT,
  due_at INTEGER, status TEXT DEFAULT 'todo',  -- todo | doing | done
  priority INTEGER DEFAULT 2, assignee_member_id TEXT, event_id TEXT
);

CREATE TABLE sms_template (
  id TEXT PRIMARY KEY, wedding_id TEXT, name TEXT NOT NULL, body TEXT NOT NULL
);

CREATE TABLE sms_batch (
  id TEXT PRIMARY KEY, wedding_id TEXT, event_id TEXT, template_id TEXT,
  body_snapshot TEXT, status TEXT DEFAULT 'queued'
);

CREATE TABLE sms_message (
  id TEXT PRIMARY KEY, batch_id TEXT REFERENCES sms_batch(id),
  guest_id TEXT, vendor_id TEXT, to_phone TEXT NOT NULL, body TEXT NOT NULL,
  segments INTEGER, status TEXT DEFAULT 'queued',  -- queued | sent | failed | skipped
  error TEXT, attempts INTEGER DEFAULT 0, sent_at INTEGER
);

CREATE TABLE app_setting (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE backup_log (id TEXT PRIMARY KEY, kind TEXT, path TEXT, size_bytes INTEGER, created_at INTEGER);

CREATE INDEX idx_event_time ON event(wedding_id, start_at);
CREATE INDEX idx_expense_cat ON expense(wedding_id, category_id);
CREATE INDEX idx_payment_exp ON payment(expense_id);
CREATE INDEX idx_guest_name ON guest(wedding_id, name);
CREATE INDEX idx_vyavhar_name ON vyavhar_entry(wedding_id, person_name);
```

Common columns (created\_at, updated\_at, deleted\_at) are added to every table by the Drizzle schema helper and are omitted above for brevity. All queries filter `deleted_at IS NULL`.

## 6. Feature 1: Wedding Setup

**Purpose:** first-run onboarding and the ability to hold more than one wedding.

**First-run flow**

1. Choose language (Hindi or English). It can be changed later.
2. Enter wedding details: title, bride and groom names, family names, **my side** (ladki wala or ladka wala), main venue, Vivah date, total budget (optional).
3. Pick events from the Bihar template list (all selected by default; untick what you do not need).
4. Set the Vivah date, and the app auto-fills the other event dates using default day offsets from the Vivah date. Every date stays editable.
5. Add helpers (members): name, phone, relation. The first member is marked owner.
6. Seeds are inserted in one transaction: events, default expense categories, default SMS templates, default checklist items.

**Event template seed** (rituals vary by family, caste and region, so everything stays editable): Barchhekai, Tilak, Haldi, Matkor, Mehendi, Sangeet, Parchhan / Dwar Puja, Jaimala, Vivah (Phere and Sindoor Daan), Kohbar, Bidai, Chauthari. Each seed row has key, English title, Hindi title, default day offset, default start time, default duration, and default checklist items.

**Default expense categories:** Tent and decoration, Catering (halwai), Band and DJ, Photo and video, Jewellery, Clothes, Pooja and samagri, Transport, Gifts, Venue and stay, Miscellaneous.

**Rules and edge cases**

- Changing the Vivah date later offers: shift all events by the same number of days (default yes) or change only the Vivah date.
- Deleting a wedding needs the user to type the wedding title to confirm, and a backup file is auto-created first.
- Multiple weddings: a switcher in Settings. Every query is scoped by the active wedding id kept in app\_setting.

## 7. Feature 2: Events and Timeline

**Purpose:** know exactly what starts when, where, and who is in charge.

**Screens**

- **Timeline:** events grouped by day (local date), with day headers and a colour strip per event. A toggle switches between list and calendar (month grid with dots).
- **Today:** big card for the running event, a card for the next event with a live countdown, and today's checklist items.
- **Event detail:** tabs for Info, Checklist, Expenses, Guests, SMS.
- **Event form:** title (English and Hindi), date, start time, end time, all-day switch, venue name, address, map link, muhurat time and note, person in charge, colour, notes, reminders.

**Validation**

- end\_at must be after start\_at (all-day events skip this).
- If the muhurat time falls outside start and end, show a warning, not an error.
- Title is required, max 80 characters.
- Map link must start with http or geo if filled.

**Status is derived, not stored** (only cancelled and manual done are stored):

```ts
export function eventPhase(e: Event, now = Date.now()) {
  if (e.status === 'cancelled') return 'cancelled';
  if (e.status === 'done') return 'done';
  if (now < e.startAt) return 'upcoming';
  if (now <= e.endAt) return 'running';
  return 'done';
}
```

**Overlap warning:** parallel events are normal (for example Haldi at both homes), so overlaps only warn.

```sql
SELECT id, title FROM event
WHERE wedding_id = :w AND deleted_at IS NULL AND id != :id
  AND start_at < :end AND end_at > :start;
```

**Reminders**

- Default reminders per event: 1 day before and 2 hours before. The user can add or remove offsets.
- On save, `reminderService.rebuild(event)` cancels the old notifications (by stored notification\_id), computes notify\_at = start\_at minus offset, skips times already in the past, schedules a local notification, and stores the new notification\_id.
- Use an Android notification channel named events with high importance. Notification tap opens the event detail screen through the event id in the notification data.
- Android keeps a limited number of pending alarms per app (around 500, and less on some brands), so keep a **rolling window**: schedule only the next 60 notifications and top up on every app open.
- **Reconcile** on app start and when the timezone changes: compare reminder rows against scheduled notifications and fix any mismatch.
- Permissions: ask for notification permission (required on Android 13 and above) at the end of onboarding, with a clear reason. Exact alarms may be restricted by default on newer Android versions, so the app should work with inexact timing and show a settings shortcut if the user wants precise alarms.
- Some brands (Xiaomi, Vivo, Oppo) kill background apps. Show a one-time screen explaining how to turn off battery optimisation for this app.

**Actions:** duplicate event, cancel event (keeps history, hides reminders), shift all events by N days, reorder events with the same start time (sort\_order).

**Linked behaviours**

- Changing the time of an event with confirmed guests shows a prompt: send an updated-time SMS to invited guests.
- Event detail Expenses tab lists expenses linked to the event, with a total.

**Edge cases:** an event crossing midnight (Vivah) belongs to the day it starts, and the timeline shows it again on the next day as 'continues'. Daylight saving is not a concern in India, but always store UTC epoch.

## 8. Feature 3: Expenses and Budget

**Purpose:** know what was promised, what was paid, and what is still due, per event, category and vendor.

**Model idea:** an *expense* is a commitment (total amount). *Payments* are the actual instalments against it (advance, balance, and so on). Balance and status are always calculated from payments.

**Screens**

- **Expense list:** search by title or vendor; filters for category, event, vendor, status, date range; summary strip at top (total committed, paid, balance).
- **Expense form:** title, category, vendor (pick or add), event (optional), total amount, due date, notes, and an optional first payment (advance) in the same form.
- **Expense detail:** total, paid, balance, status badge, list of payments, a button **Pay balance** that prefilled the remaining amount, and add receipt.
- **Add payment sheet:** amount, mode (cash, UPI, cheque, bank, other), date (default today), paid by (member), reference or cheque number, note, receipt photo.
- **Budget screen:** per-category cards with a progress bar (spent vs budget) and a total at the top. A bar turns red above 100 percent.

**Money input component**

- Digits only with an Indian-grouped live preview (1,25,000).
- Shows the amount in words under the field in the current language (for example: one lakh twenty-five thousand rupees). This prevents zero mistakes.
- Converts to paise on save. Rejects negative values.

**Calculations**

```ts
const paid = payments.reduce((s, p) => s + p.amountPaise, 0);
const balance = expense.totalPaise - paid;
const status = paid === 0 ? 'unpaid' : paid < expense.totalPaise ? 'partial'
  : paid === expense.totalPaise ? 'paid' : 'overpaid';
```

**Dashboard queries**

```sql
-- Total committed
SELECT COALESCE(SUM(total_paise),0) FROM expense WHERE wedding_id=:w AND deleted_at IS NULL;

-- Total paid
SELECT COALESCE(SUM(p.amount_paise),0) FROM payment p
JOIN expense e ON e.id = p.expense_id
WHERE e.wedding_id=:w AND p.deleted_at IS NULL AND e.deleted_at IS NULL;

-- Spent per category
SELECT c.name, c.budget_paise, COALESCE(SUM(p.amount_paise),0) AS paid
FROM expense_category c
LEFT JOIN expense e ON e.category_id=c.id AND e.deleted_at IS NULL
LEFT JOIN payment p ON p.expense_id=e.id AND p.deleted_at IS NULL
WHERE c.wedding_id=:w GROUP BY c.id;

-- Due in next 7 days with balance
SELECT e.id, e.title, e.due_on,
  e.total_paise - COALESCE((SELECT SUM(amount_paise) FROM payment
    WHERE expense_id=e.id AND deleted_at IS NULL),0) AS balance
FROM expense e
WHERE e.wedding_id=:w AND e.deleted_at IS NULL AND e.due_on BETWEEN :now AND :now+604800000
ORDER BY e.due_on;
```

**Due-date reminders:** for expenses with a balance and a due date, schedule a local notification at 9 AM the day before and on the due day. Cancel it when the balance reaches zero.

**Receipts:** pick from gallery or camera, resize to a maximum of 1280 px and JPEG quality 70, save to the app documents folder under receipts/, and store only the relative path. Receipts are included in full backups.

**Rules and edge cases**

- Payment larger than the balance: ask for confirmation, then allow (status becomes overpaid).
- Editing the total below the amount already paid: warn and allow.
- Deleting an expense soft-deletes its payments too, with a confirmation that shows the paid amount.
- Sum of category budgets above the total wedding budget: show a warning banner on the Budget screen.
- Cash payments have no proof, so the paid-by member and the note fields are strongly shown.

## 9. Feature 4: Grocery and Samagri Lists

**Purpose:** plan and track everything to be bought (halwai raw material, pooja samagri, general shopping) with quantity, rate and who is responsible.

**Screens**

- **Lists overview:** one card per list (for example Haldi samagri, Vivah catering), showing items bought out of total and the estimated total cost.
- **List detail:** items split into Pending and Bought. A quick-add row at the bottom (name, qty, unit) for fast typing. Swipe right to mark bought, swipe left to delete.
- **Item form:** name (English and Hindi), qty, unit, rate, notes, assigned member, vendor.

**Fields and rules**

- Units: kg, g, litre, ml, piece, packet, dozen, quintal (user can type a custom unit).
- Line total = round(qty x rate\_paise). Rate can be empty (treated as 0, shown as 'rate not set').
- A list belongs to one event or to the whole wedding.
- Duplicate warning when the same name and unit already exist in the same list.

**Useful actions**

- **Scale list:** multiply all quantities by a factor (for example, catering planned for 300 guests, now 450, so factor 1.5). Quantities round to 2 decimals.
- **Create expense from list:** makes an expense with the list total, in the Catering or Pooja category, linked to the same event.
- **Share list:** plain-text version for WhatsApp (item, qty, unit per line), or a PDF, to hand to the shopkeeper.
- **Import from Excel:** see Feature 11.

```sql
SELECT l.id, l.name,
  SUM(ROUND(i.qty * i.rate_paise)) AS total_paise,
  SUM(CASE WHEN i.status = 'bought' THEN 1 ELSE 0 END) AS bought,
  COUNT(i.id) AS items
FROM grocery_list l
LEFT JOIN grocery_item i ON i.list_id = l.id AND i.deleted_at IS NULL
WHERE l.wedding_id = :w AND l.deleted_at IS NULL
GROUP BY l.id;
```

**Edge cases:** qty must be above 0; very long lists use virtualised rendering; marking bought can optionally ask for the actual rate paid.

## 10. Feature 5: Guests and Family

**Purpose:** know who is invited, who is coming, how many heads to feed, and where everyone will stay.

**Screens**

- **Guest list:** search by name, phone or village; filters for side, RSVP, village, event and stay. Summary strip: families, total heads, confirmed heads.
- **Guest form:** name, phone, relation, village, side, party size, events invited to, RSVP, stay unit, pickup note, notes.
- **Quick add:** paste many lines in the form Name, Phone, Village, or pick several people from phone contacts (expo-contacts, optional permission).
- **Stay allocation:** stay units (house, guest house, hotel rooms) with capacity bars and the guests placed in each.
- **Pickup and drop list:** guests with pickup notes, sorted by arrival time, printable.

**Rules**

- party\_size is at least 1. One guest row represents one family or group.
- Phone: strip spaces, +91 and leading 0; a valid Indian mobile has 10 digits starting with 6 to 9. Invalid phones are saved but flagged, and skipped by SMS.
- Duplicate detection: same phone, or same normalised name plus village. Show a merge suggestion, never merge silently.
- Default invitation: all main events. A quick action invites a selected group to a single event.
- Stay capacity: warn when the sum of party sizes in a stay unit exceeds its capacity.
- RSVP is set manually (offline app). One tap changes it from the list.

```sql
-- Heads expected at an event
SELECT COALESCE(SUM(g.party_size), 0) FROM guest g
JOIN guest_event ge ON ge.guest_id = g.id
WHERE ge.event_id = :e AND g.deleted_at IS NULL AND g.rsvp != 'declined';
```

## 11. Feature 6: Vyavhar / Nyota Register

**Purpose:** record every gift and cash received at the wedding, and what the family gave at other weddings, so it can be returned fairly later.

**Screens**

- **Quick entry:** built for speed because many entries arrive in a short time. Fields: person name (autocomplete from earlier entries), village, relation, direction (received or given), kind (cash or gift), amount keypad, gift description, event. After saving, the form resets and stays open for the next entry.
- **Register list:** search by name or village, total received (cash), count of gifts, grouped by village on request.
- **Person ledger:** all entries for one person across received and given, with a net balance.
- **Return list:** people with a positive net (received more than given), useful when planning future returns.

**Rules**

- Name is required. 'Unknown' is allowed with a note.
- Gift entries may have amount 0 with a description (for example, a utensil set). Cash entries need an amount above 0.
- Name matching for ledgers uses a normalised key: trim, lowercase, remove common suffixes such as ji and shri. Show a 'possible duplicate people' screen to merge spellings.
- Old register data (earlier weddings) can be loaded through Excel import as opening records with direction given or received and an earlier date.
- A separate lock can hide this screen behind the app PIN (see Feature 12), since it holds sensitive family data.

```sql
SELECT MIN(person_name) AS person, MIN(village) AS village,
  SUM(CASE WHEN direction = 'received' THEN amount_paise ELSE -amount_paise END) AS net_paise
FROM vyavhar_entry
WHERE wedding_id = :w AND deleted_at IS NULL
GROUP BY lower(trim(person_name)), lower(trim(village))
ORDER BY net_paise DESC;
```

**Edge cases:** edits keep updated\_at so the latest value wins in merges; deleted entries go to the trash; amounts shown to the rupee, stored in paise.

## 12. Feature 7: Vendors

**Purpose:** one contact book for everyone who is paid or coordinates on the day.

- **Fields:** name, service type (tent, DJ, band, photographer, halwai, decorator, priest, transport, other), phone, alternate phone, address, rating (1 to 5), notes.
- **List:** search and filter by service type. Each row has a Call button (tel link) and a WhatsApp button (wa.me link). Both open external apps, so no extra permission is needed.
- **Vendor detail:** linked expenses with total, paid and balance, and linked events. A button sends the vendor an SMS with exact event timing and venue, using the SMS feature and a vendor template.
- **Add from phone contacts** is optional.
- **Deleting a vendor** that has expenses asks for confirmation, then clears the vendor link on those expenses rather than deleting them.

## 13. Feature 8: Tasks

**Purpose:** a simple shared to-do list so nothing is forgotten.

- **Screens:** list with tabs To do, Doing, Done; filters for assignee, event and due date; quick add by title; full form with notes, due date and time, priority, assignee, event.
- **Status flow:** todo, doing, done. Marking done stores the time.
- **Overdue:** tasks past due and not done show a red badge and appear first.
- **Reminders:** a local notification at 9 AM on the due date, and a morning digest of overdue tasks.
- **Progress:** each event shows tasks done out of total.
- **Send task by SMS:** one tap sends the task text to the assigned member (uses the SMS queue).
- Tasks have no sub-tasks or recurrence in v1.

## 14. Feature 9: SMS Messaging

**Purpose:** send event details, reminders and changes to guests, vendors and helpers by SMS, with a clear record of who got what.

**Flow:** choose recipients, choose or edit a template, preview, confirm, send through a queue, review the log.

**Templates and placeholders**

- Placeholders: {name}, {family}, {event}, {date}, {time}, {venue}, {map}, {host}.
- Seed templates in Hindi and English: invitation, reminder, time change, venue change, thanks, vendor timing, task.
- Rendering is strict: missing values block the send and list the guests who lack the data.

```ts
export function render(body: string, vars: Record<string, string>) {
  const missing: string[] = [];
  const text = body.replace(/\{(\w+)\}/g, (_m, k) => vars[k] ?? (missing.push(k), ''));
  return { text, missing };
}
```

**Segment counter (shown live in the preview)**

- GSM-7 messages (plain English text) hold 160 characters in one SMS, or 153 per part when split.
- Any Hindi (Devanagari) character, or characters such as curly quotes, switches the whole message to Unicode: 70 characters in one SMS, or 67 per part.
- Sanitise English templates by replacing curly quotes and long dashes with plain ones so the message stays cheap.

```ts
export function smsSegments(text: string) {
  const gsm = [...text].every(ch => GSM7_CHARS.includes(ch)); // GSM7_CHARS: constant string
  const len = [...text].length;
  const single = gsm ? 160 : 70;
  const multi = gsm ? 153 : 67;
  return len <= single ? 1 : Math.ceil(len / multi);
}
```

This is an approximation (some GSM characters count double, and emoji are counted differently by carriers), so always show it as 'about N SMS per person'.

**Recipient selection**

- From an event: invited guests, filterable by side and RSVP.
- Custom pick from guests, vendors and members.
- Skip rows with no valid phone (status skipped, reason shown). Send once per phone number if a number is shared by several guest rows.
- Confirmation screen: number of recipients, segments per message, total SMS count, a sample rendered message, and a note that normal SMS charges apply.

**Send modes**

1. **Direct send (default for bulk):** native SmsManager through react-native-get-sms-android. Needs the SEND\_SMS permission, requested at the first send with a clear reason. Verify that the library sends long messages as multipart; if it does not, write a small Kotlin native module that uses divideMessage and sendMultipartTextMessage. Optional: choose the SIM on dual-SIM phones (needs the phone state permission).
2. **Open in SMS app (fallback, no permission):** expo-sms opens the composer prefilled. Personalised messages must be opened one by one, so this suits small groups.

**Queue behaviour**

- Messages are stored as sms\_message rows (status queued) before sending, so the queue survives app restarts.
- Sent one at a time with a delay (default 3 seconds, configurable).
- After each chunk (default 25 messages) the queue pauses and asks to continue. Android throttles apps that send many SMS quickly and may show a confirmation prompt, and some carriers limit how many SMS a SIM can send per day, so large lists should be split into batches or days.
- The screen is kept awake during sending. Pause, resume and cancel are available.
- 'sent' means the phone handed the message to the network. Delivery reports are not relied on.

```ts
async function runQueue(batchId: string, opts: { delayMs: number; chunk: number }) {
  let inChunk = 0;
  for (const msg of await repo.queued(batchId)) {
    if (await isCancelled(batchId)) break;
    const res = await smsAdapter.send(msg.toPhone, msg.body);   // ok | error code
    await repo.markResult(msg.id, res);
    if (++inChunk >= opts.chunk) { await waitForUserContinue(); inChunk = 0; }
    await sleep(opts.delayMs);
  }
}
```

**Log:** per batch and per person (sent, failed, skipped, with error text and time). Retry failed with one tap. Export the log to Excel.

**Edge cases:** permission denied (offer the fallback mode); airplane mode or no balance (messages fail and stay retryable); app killed mid-batch (resume from the queue); editing a template after queuing does not change queued text, because the batch stores a snapshot of the body.

## 15. Feature 10: Export and Backup

**Excel and CSV export**

- Exportable sheets: Events, Expenses, Payments, Grocery, Guests, Vyavhar, Vendors, Tasks, SMS log. Each can be exported alone, or all together as one workbook.
- Build with SheetJS: json\_to\_sheet for each table, write as base64 xlsx, save with expo-file-system, then open the share sheet with expo-sharing.
- Money columns are written as rupee numbers (paise divided by 100). Dates are written as readable local text (dd-MM-yyyy hh:mm) so they look right in any sheet.
- CSV is written as UTF-8 with a byte-order mark so Hindi text displays correctly when opened in Excel.
- Column headers follow the app language, with an option to use English always.

**PDF export** (expo-print, HTML to PDF)

- Templates: day-wise event schedule, budget summary, guest list, payments due, grocery list.
- Embed a Devanagari font (for example Noto Sans Devanagari) as base64 in the HTML so Hindi renders the same on every phone.

**Full backup**

- A single file with the extension .wmbackup, which is a zip created with a zip library, containing data.json (all tables), a receipts folder, and manifest.json (app name, schema version, created time, wedding id, row counts, checksum).
- Saved with the Storage Access Framework, so the user picks a folder (Downloads, Drive) without any storage permission, and can also share it directly to WhatsApp or Drive.
- **Auto-backup:** on app open, if data changed since the last backup, write a backup into the app's private folder. Keep the last 7.
- **Backup nudge:** a banner appears if no copy has been saved outside the app for 7 days. This matters most, because a lost phone otherwise means lost data.

**Restore**

- Validate manifest and checksum, and refuse files from a newer schema version.
- Older schema versions are upgraded in memory before import.
- Two modes: **Replace all** (an automatic backup of current data is taken first) and **Merge** (rows matched by id, the row with the newer updated\_at wins).

**Sharing between phones:** the same bundle can be scoped to one event or one list, so a relative can export it, send it on WhatsApp, and the other phone imports it with Merge. Because IDs are ULIDs, merging never creates duplicates.

## 16. Feature 11: Import from Excel / CSV

**Targets:** grocery items, guests, vendors, Vyavhar opening records, and expenses (optional).

**Flow**

1. Pick a file with expo-document-picker (xlsx, xls, csv). Read it as base64 and parse with SheetJS.
2. Choose the sheet if there are several. Header row is detected as the first row with at least two non-empty cells, and can be changed.
3. **Column mapping screen:** every app field gets a dropdown of the sheet's columns. The app pre-matches using a synonym dictionary in English and Hindi (for example item, saman, name; qty, matra; rate, dar; unit, ikai; phone, mobile). The user can fix any match.
4. **Preview:** first 20 rows shown as they will be imported, with problem cells highlighted (bad phone, non-numeric amount, empty name).
5. **Options:** target list (for grocery), and a duplicate rule: skip duplicates, update existing, or add all.
6. **Import** runs in a single transaction. Rows with errors are skipped, not fatal.
7. **Result summary:** added, updated, skipped, failed. Failed rows can be downloaded as an Excel file with a reason column.
8. **Undo import:** each import writes an import\_batch\_id on the rows it creates (a nullable column on guest, vendor, grocery\_item, vyavhar\_entry and expense), so the whole import can be soft-deleted in one tap.

**Parsing rules**

- Amounts: strip the rupee sign, commas and spaces, then convert to paise. Reject text that is not a number.
- Phones: same normalisation as Feature 5.
- Quantity: numeric only. Unknown units are kept as free text.
- Duplicate keys: grocery by list, lower(name) and unit; guest by phone or name plus village; vendor by phone or name; Vyavhar by name, village, amount and date.
- Limits: warn above 5 MB or 5000 rows, and parse in chunks so the screen does not freeze.

**Sample templates:** a Download sample button creates an xlsx with the right headers (Hindi and English) and two example rows for the chosen target, so family members can fill it before importing.

## 17. Feature 12: Security, Settings and Basics

**App lock**

- PIN of 4 to 6 digits, stored as a salted hash in expo-secure-store. Biometric unlock is optional.
- Auto-lock after 1 minute in the background (configurable). Optional block of screenshots and the recent-apps preview.
- A forgotten PIN cannot be recovered without losing the lock, so setup warns the user to keep a backup. The recovery path is restoring from a backup file on a fresh install.
- Optional second lock only for the Vyavhar screen.
- The database file itself is not encrypted in v1. Encryption with SQLCipher is a possible later upgrade.

**Settings**

- Language, active wedding, members, expense categories, event templates, SMS templates, reminder defaults, backup status, trash, storage used, about and version.

**Trash:** deleted items from every module can be restored for 30 days, then they are purged on app start.

**Accessibility:** large text support up to 200 percent, minimum 48 dp touch targets, good contrast, and Hindi labels on all buttons.

## 18. Cross-Cutting Concerns

**Android permissions**

| Permission | Used for | When asked |
| --- | --- | --- |
| POST\_NOTIFICATIONS | Event, due and task reminders | End of onboarding |
| SEND\_SMS | Direct SMS sending | First send |
| CAMERA | Receipt photos | First capture |
| READ\_CONTACTS (optional) | Add guests from contacts | First use of Add from contacts |
| Storage | Not needed; the Storage Access Framework is used | Not applicable |

**Performance**

- Use FlashList for long lists (guests, Vyavhar, expenses) and load in pages of 50.
- Wrap multi-row writes in transactions; add indexes as listed in the data model.
- Avoid one query per row in lists; use joins or grouped queries.
- Run exports and imports in chunks and show progress.

**Testing**

- Unit tests (Jest): money and amount-in-words, event phase, expense status, template rendering, SMS segment counter, import parser and mapper, merge logic.
- Integration tests: repositories against SQLite in Node.
- Manual checklist: airplane mode usage; reboot and check reminders still fire; backup on phone A and restore on phone B; Hindi SMS segments; 500 guests and 1000 expenses scroll test; low-end phone test.
- Device matrix: at least one each of Samsung, Xiaomi or Redmi, Vivo or Oppo, and a phone with 2 GB RAM.

**Build and release**

- Set a stable Android package name and increase versionCode for every release.
- Build an APK with an EAS build profile whose build type is apk, or build locally with Gradle (assembleRelease).
- Create one signing keystore, **back it up in two places**, and never lose its password. Without it, installed apps cannot be updated.
- Distribute the APK by WhatsApp or Drive with short install instructions (allow installs from unknown sources). Show the app version in Settings so families know whether they are on the latest.

**Milestones**

| Week | Deliverable |
| --- | --- |
| 1 | Project setup, schema, migrations, seeds, onboarding |
| 2 to 3 | Events, timeline, reminders, expenses, budget, dashboard |
| 4 to 5 | Grocery, guests, Vyavhar, vendors, tasks, Hindi and English |
| 6 | Excel, PDF, full backup, restore, import |
| 7 | SMS templates, queue, log |
| 8 | App lock, testing on real phones, signed APK, trial at a real function |

**Risks and mitigations**

| Risk | Mitigation |
| --- | --- |
| Carriers or Android limit bulk SMS | Chunked queue, delays, split across days, clear warnings before sending |
| Phones kill background apps and reminders miss | Rolling alarm window, reconcile on open, battery optimisation guide |
| Data lost with the phone | Auto-backup, weekly external backup nudge, easy restore |
| Messy Excel files | Column mapping, preview, row-level errors, undo import |
| Hindi text breaks in PDF or SMS cost surprises | Embedded font, live segment counter |
| Scope creep | Ship events and expenses first, add the rest in the order of the milestone table |
