import * as SQLite from 'expo-sqlite';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import * as schema from './schema';

const expoDb = SQLite.openDatabaseSync('vivah.db');

export const db = drizzle(expoDb, { schema });
export const rawSqlite = expoDb;

let initialized = false;

export async function initDatabase(): Promise<void> {
  if (initialized) return;

  expoDb.execSync(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS wedding (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      bride_name TEXT,
      groom_name TEXT,
      bride_family TEXT,
      groom_family TEXT,
      my_side TEXT NOT NULL DEFAULT 'ladki' CHECK (my_side IN ('ladki','ladka')),
      main_venue TEXT,
      vivah_date INTEGER,
      total_budget INTEGER NOT NULL DEFAULT 0,
      lang TEXT NOT NULL DEFAULT 'hi' CHECK (lang IN ('hi','en')),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS member (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL REFERENCES wedding(id),
      name TEXT NOT NULL,
      phone TEXT,
      relation TEXT,
      is_owner INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS event (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL REFERENCES wedding(id),
      template_key TEXT,
      title TEXT NOT NULL,
      title_hi TEXT,
      start_at INTEGER NOT NULL,
      end_at INTEGER NOT NULL,
      all_day INTEGER NOT NULL DEFAULT 0,
      venue_name TEXT,
      venue_address TEXT,
      map_url TEXT,
      muhurat_at INTEGER,
      muhurat_note TEXT,
      owner_member_id TEXT REFERENCES member(id),
      status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','cancelled','done')),
      color TEXT,
      notes TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS event_checklist_item (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES event(id),
      title TEXT NOT NULL,
      is_done INTEGER NOT NULL DEFAULT 0,
      assignee_member_id TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS sub_event (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES event(id),
      wedding_id TEXT NOT NULL REFERENCES wedding(id),
      title TEXT NOT NULL,
      title_hi TEXT,
      start_at INTEGER NOT NULL,
      end_at INTEGER NOT NULL,
      venue_name TEXT,
      venue_address TEXT,
      muhurat_at INTEGER,
      muhurat_note TEXT,
      status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','cancelled','done')),
      notes TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS reminder (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES event(id),
      offset_minutes INTEGER NOT NULL,
      notify_at INTEGER,
      notification_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS expense_category (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      name TEXT NOT NULL,
      name_hi TEXT,
      icon TEXT,
      budget_paise INTEGER NOT NULL DEFAULT 0,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS vendor (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      name TEXT NOT NULL,
      service_type TEXT,
      phone TEXT,
      alt_phone TEXT,
      address TEXT,
      rating INTEGER,
      notes TEXT,
      import_batch_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS expense (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      category_id TEXT REFERENCES expense_category(id),
      vendor_id TEXT REFERENCES vendor(id),
      event_id TEXT REFERENCES event(id),
      title TEXT NOT NULL,
      total_paise INTEGER NOT NULL CHECK (total_paise >= 0),
      due_on INTEGER,
      notes TEXT,
      import_batch_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS payment (
      id TEXT PRIMARY KEY,
      expense_id TEXT NOT NULL REFERENCES expense(id),
      amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
      mode TEXT NOT NULL DEFAULT 'cash' CHECK (mode IN ('cash','upi','cheque','bank','other')),
      paid_on INTEGER NOT NULL,
      paid_by_member_id TEXT,
      reference TEXT,
      note TEXT,
      receipt_path TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS grocery_list (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      event_id TEXT,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'general' CHECK (kind IN ('catering','samagri','general')),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS grocery_item (
      id TEXT PRIMARY KEY,
      list_id TEXT NOT NULL REFERENCES grocery_list(id),
      name TEXT NOT NULL,
      name_hi TEXT,
      qty REAL NOT NULL DEFAULT 1,
      unit TEXT,
      rate_paise INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','bought')),
      assignee_member_id TEXT,
      vendor_id TEXT,
      notes TEXT,
      import_batch_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS stay_unit (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      name TEXT NOT NULL,
      location TEXT,
      capacity INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS guest (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      relation TEXT,
      village TEXT,
      side TEXT NOT NULL DEFAULT 'ladki' CHECK (side IN ('ladki','ladka')),
      party_size INTEGER NOT NULL DEFAULT 1,
      rsvp TEXT NOT NULL DEFAULT 'pending' CHECK (rsvp IN ('pending','confirmed','declined')),
      stay_unit_id TEXT REFERENCES stay_unit(id),
      pickup_note TEXT,
      notes TEXT,
      import_batch_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS guest_event (
      guest_id TEXT NOT NULL REFERENCES guest(id),
      event_id TEXT NOT NULL REFERENCES event(id),
      PRIMARY KEY (guest_id, event_id)
    );

    CREATE TABLE IF NOT EXISTS vyavhar_entry (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      person_name TEXT NOT NULL,
      village TEXT,
      relation TEXT,
      phone TEXT,
      direction TEXT NOT NULL DEFAULT 'received' CHECK (direction IN ('received','given')),
      kind TEXT NOT NULL DEFAULT 'cash' CHECK (kind IN ('cash','gift')),
      amount_paise INTEGER NOT NULL DEFAULT 0,
      gift_desc TEXT,
      entry_date INTEGER,
      event_id TEXT,
      is_settled INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      import_batch_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS task (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      title TEXT NOT NULL,
      notes TEXT,
      due_at INTEGER,
      completed_at INTEGER,
      status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','doing','done')),
      priority INTEGER NOT NULL DEFAULT 2,
      assignee_member_id TEXT,
      event_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS sms_template (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      name TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS sms_batch (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL,
      event_id TEXT,
      template_id TEXT,
      body_snapshot TEXT,
      status TEXT NOT NULL DEFAULT 'queued',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS sms_message (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL REFERENCES sms_batch(id),
      guest_id TEXT,
      vendor_id TEXT,
      to_phone TEXT NOT NULL,
      body TEXT NOT NULL,
      segments INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'queued',
      error TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      sent_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS app_setting (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS backup_log (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      path TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_event_time ON event(wedding_id, start_at);
    CREATE INDEX IF NOT EXISTS idx_sub_event_event ON sub_event(event_id, start_at);
    CREATE INDEX IF NOT EXISTS idx_expense_cat ON expense(wedding_id, category_id);
    CREATE INDEX IF NOT EXISTS idx_payment_exp ON payment(expense_id);
    CREATE INDEX IF NOT EXISTS idx_guest_name ON guest(wedding_id, name);
    CREATE INDEX IF NOT EXISTS idx_vyavhar_name ON vyavhar_entry(wedding_id, person_name);
  `);

  const CURRENT_SCHEMA_VERSION = 1;
  const versionRow = expoDb.getFirstSync<{ user_version: number }>('PRAGMA user_version;');
  const currentVersion = versionRow?.user_version ?? 0;

  if (currentVersion < CURRENT_SCHEMA_VERSION) {
    // Future incremental ALTER TABLE migrations go here keyed by version < N
    expoDb.execSync(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
  }

  // Purge soft-deleted rows older than 30 days on app start
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const softTables = [
    'event_checklist_item',
    'sub_event',
    'reminder',
    'payment',
    'grocery_item',
    'vyavhar_entry',
    'task',
    'sms_message',
    'sms_batch',
    'sms_template',
    'guest',
    'stay_unit',
    'grocery_list',
    'expense',
    'vendor',
    'expense_category',
    'event',
    'member',
    'wedding',
  ];
  for (const tbl of softTables) {
    expoDb.execSync(`DELETE FROM ${tbl} WHERE deleted_at IS NOT NULL AND deleted_at < ${thirtyDaysAgo};`);
  }

  initialized = true;
}

