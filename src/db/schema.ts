import {
  sqliteTable,
  text,
  integer,
  real,
  primaryKey,
  index,
} from 'drizzle-orm/sqlite-core';

const commonTimestamps = {
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  deletedAt: integer('deleted_at'),
};

export const wedding = sqliteTable('wedding', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  brideName: text('bride_name'),
  groomName: text('groom_name'),
  brideFamily: text('bride_family'),
  groomFamily: text('groom_family'),
  mySide: text('my_side', { enum: ['ladki', 'ladka'] }).default('ladki').notNull(),
  mainVenue: text('main_venue'),
  vivahDate: integer('vivah_date'),
  totalBudget: integer('total_budget').default(0).notNull(), // paise
  lang: text('lang', { enum: ['hi', 'en'] }).default('hi').notNull(),
  ...commonTimestamps,
});

export const member = sqliteTable('member', {
  id: text('id').primaryKey(),
  weddingId: text('wedding_id')
    .notNull()
    .references(() => wedding.id),
  name: text('name').notNull(),
  phone: text('phone'),
  relation: text('relation'),
  isOwner: integer('is_owner').default(0).notNull(),
  ...commonTimestamps,
});

export const event = sqliteTable(
  'event',
  {
    id: text('id').primaryKey(),
    weddingId: text('wedding_id')
      .notNull()
      .references(() => wedding.id),
    templateKey: text('template_key'),
    title: text('title').notNull(),
    titleHi: text('title_hi'),
    startAt: integer('start_at').notNull(),
    endAt: integer('end_at').notNull(),
    allDay: integer('all_day').default(0).notNull(),
    venueName: text('venue_name'),
    venueAddress: text('venue_address'),
    mapUrl: text('map_url'),
    muhuratAt: integer('muhurat_at'),
    muhuratNote: text('muhurat_note'),
    ownerMemberId: text('owner_member_id').references(() => member.id),
    status: text('status', { enum: ['planned', 'cancelled', 'done'] })
      .default('planned')
      .notNull(),
    color: text('color'),
    notes: text('notes'),
    sortOrder: integer('sort_order').default(0).notNull(),
    ...commonTimestamps,
  },
  (table) => [index('idx_event_time').on(table.weddingId, table.startAt)]
);

export const eventChecklistItem = sqliteTable('event_checklist_item', {
  id: text('id').primaryKey(),
  eventId: text('event_id')
    .notNull()
    .references(() => event.id),
  title: text('title').notNull(),
  isDone: integer('is_done').default(0).notNull(),
  assigneeMemberId: text('assignee_member_id'),
  sortOrder: integer('sort_order').default(0).notNull(),
  ...commonTimestamps,
});

export const subEvent = sqliteTable(
  'sub_event',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => event.id),
    weddingId: text('wedding_id')
      .notNull()
      .references(() => wedding.id),
    title: text('title').notNull(),
    titleHi: text('title_hi'),
    startAt: integer('start_at').notNull(),
    endAt: integer('end_at').notNull(),
    venueName: text('venue_name'),
    venueAddress: text('venue_address'),
    muhuratAt: integer('muhurat_at'),
    muhuratNote: text('muhurat_note'),
    status: text('status', { enum: ['planned', 'cancelled', 'done'] })
      .default('planned')
      .notNull(),
    notes: text('notes'),
    sortOrder: integer('sort_order').default(0).notNull(),
    ...commonTimestamps,
  },
  (table) => [index('idx_sub_event_event').on(table.eventId, table.startAt)]
);

export const reminder = sqliteTable('reminder', {
  id: text('id').primaryKey(),
  eventId: text('event_id')
    .notNull()
    .references(() => event.id),
  offsetMinutes: integer('offset_minutes').notNull(),
  notifyAt: integer('notify_at'),
  notificationId: text('notification_id'),
  ...commonTimestamps,
});

export const expenseCategory = sqliteTable('expense_category', {
  id: text('id').primaryKey(),
  weddingId: text('wedding_id').notNull(),
  name: text('name').notNull(),
  nameHi: text('name_hi'),
  icon: text('icon'),
  budgetPaise: integer('budget_paise').default(0).notNull(),
  isDefault: integer('is_default').default(0).notNull(),
  ...commonTimestamps,
});

export const vendor = sqliteTable('vendor', {
  id: text('id').primaryKey(),
  weddingId: text('wedding_id').notNull(),
  name: text('name').notNull(),
  serviceType: text('service_type'),
  phone: text('phone'),
  altPhone: text('alt_phone'),
  address: text('address'),
  rating: integer('rating'),
  notes: text('notes'),
  importBatchId: text('import_batch_id'),
  ...commonTimestamps,
});

export const expense = sqliteTable(
  'expense',
  {
    id: text('id').primaryKey(),
    weddingId: text('wedding_id').notNull(),
    categoryId: text('category_id').references(() => expenseCategory.id),
    vendorId: text('vendor_id').references(() => vendor.id),
    eventId: text('event_id').references(() => event.id),
    title: text('title').notNull(),
    totalPaise: integer('total_paise').notNull(),
    dueOn: integer('due_on'),
    notes: text('notes'),
    importBatchId: text('import_batch_id'),
    ...commonTimestamps,
  },
  (table) => [index('idx_expense_cat').on(table.weddingId, table.categoryId)]
);

export const payment = sqliteTable(
  'payment',
  {
    id: text('id').primaryKey(),
    expenseId: text('expense_id')
      .notNull()
      .references(() => expense.id),
    amountPaise: integer('amount_paise').notNull(),
    mode: text('mode', { enum: ['cash', 'upi', 'cheque', 'bank', 'other'] })
      .default('cash')
      .notNull(),
    paidOn: integer('paid_on').notNull(),
    paidByMemberId: text('paid_by_member_id'),
    reference: text('reference'),
    note: text('note'),
    receiptPath: text('receipt_path'),
    ...commonTimestamps,
  },
  (table) => [index('idx_payment_exp').on(table.expenseId)]
);

export const groceryList = sqliteTable('grocery_list', {
  id: text('id').primaryKey(),
  weddingId: text('wedding_id').notNull(),
  eventId: text('event_id'),
  name: text('name').notNull(),
  kind: text('kind', { enum: ['catering', 'samagri', 'general'] })
    .default('general')
    .notNull(),
  ...commonTimestamps,
});

export const groceryItem = sqliteTable('grocery_item', {
  id: text('id').primaryKey(),
  listId: text('list_id')
    .notNull()
    .references(() => groceryList.id),
  name: text('name').notNull(),
  nameHi: text('name_hi'),
  qty: real('qty').default(1).notNull(),
  unit: text('unit'),
  ratePaise: integer('rate_paise').default(0).notNull(),
  status: text('status', { enum: ['pending', 'bought'] })
    .default('pending')
    .notNull(),
  assigneeMemberId: text('assignee_member_id'),
  vendorId: text('vendor_id'),
  notes: text('notes'),
  importBatchId: text('import_batch_id'),
  ...commonTimestamps,
});

export const stayUnit = sqliteTable('stay_unit', {
  id: text('id').primaryKey(),
  weddingId: text('wedding_id').notNull(),
  name: text('name').notNull(),
  location: text('location'),
  capacity: integer('capacity'),
  ...commonTimestamps,
});

export const guest = sqliteTable(
  'guest',
  {
    id: text('id').primaryKey(),
    weddingId: text('wedding_id').notNull(),
    name: text('name').notNull(),
    phone: text('phone'),
    relation: text('relation'),
    village: text('village'),
    side: text('side', { enum: ['ladki', 'ladka'] }).default('ladki').notNull(),
    partySize: integer('party_size').default(1).notNull(),
    rsvp: text('rsvp', { enum: ['pending', 'confirmed', 'declined'] })
      .default('pending')
      .notNull(),
    stayUnitId: text('stay_unit_id').references(() => stayUnit.id),
    pickupNote: text('pickup_note'),
    notes: text('notes'),
    importBatchId: text('import_batch_id'),
    ...commonTimestamps,
  },
  (table) => [index('idx_guest_name').on(table.weddingId, table.name)]
);

export const guestEvent = sqliteTable(
  'guest_event',
  {
    guestId: text('guest_id')
      .notNull()
      .references(() => guest.id),
    eventId: text('event_id')
      .notNull()
      .references(() => event.id),
  },
  (table) => [primaryKey({ columns: [table.guestId, table.eventId] })]
);

export const vyavharEntry = sqliteTable(
  'vyavhar_entry',
  {
    id: text('id').primaryKey(),
    weddingId: text('wedding_id').notNull(),
    personName: text('person_name').notNull(),
    village: text('village'),
    relation: text('relation'),
    phone: text('phone'),
    direction: text('direction', { enum: ['received', 'given'] })
      .default('received')
      .notNull(),
    kind: text('kind', { enum: ['cash', 'gift'] }).default('cash').notNull(),
    amountPaise: integer('amount_paise').default(0).notNull(),
    giftDesc: text('gift_desc'),
    entryDate: integer('entry_date'),
    eventId: text('event_id'),
    isSettled: integer('is_settled').default(0).notNull(),
    notes: text('notes'),
    importBatchId: text('import_batch_id'),
    ...commonTimestamps,
  },
  (table) => [index('idx_vyavhar_name').on(table.weddingId, table.personName)]
);

export const task = sqliteTable('task', {
  id: text('id').primaryKey(),
  weddingId: text('wedding_id').notNull(),
  title: text('title').notNull(),
  notes: text('notes'),
  dueAt: integer('due_at'),
  completedAt: integer('completed_at'),
  status: text('status', { enum: ['todo', 'doing', 'done'] })
    .default('todo')
    .notNull(),
  priority: integer('priority').default(2).notNull(),
  assigneeMemberId: text('assignee_member_id'),
  eventId: text('event_id'),
  ...commonTimestamps,
});

export const smsTemplate = sqliteTable('sms_template', {
  id: text('id').primaryKey(),
  weddingId: text('wedding_id').notNull(),
  name: text('name').notNull(),
  body: text('body').notNull(),
  ...commonTimestamps,
});

export const smsBatch = sqliteTable('sms_batch', {
  id: text('id').primaryKey(),
  weddingId: text('wedding_id').notNull(),
  eventId: text('event_id'),
  templateId: text('template_id'),
  bodySnapshot: text('body_snapshot'),
  status: text('status', { enum: ['queued', 'running', 'paused', 'completed', 'cancelled'] })
    .default('queued')
    .notNull(),
  ...commonTimestamps,
});

export const smsMessage = sqliteTable('sms_message', {
  id: text('id').primaryKey(),
  batchId: text('batch_id')
    .notNull()
    .references(() => smsBatch.id),
  guestId: text('guest_id'),
  vendorId: text('vendor_id'),
  toPhone: text('to_phone').notNull(),
  body: text('body').notNull(),
  segments: integer('segments').default(1).notNull(),
  status: text('status', { enum: ['queued', 'sent', 'failed', 'skipped'] })
    .default('queued')
    .notNull(),
  error: text('error'),
  attempts: integer('attempts').default(0).notNull(),
  sentAt: integer('sent_at'),
  ...commonTimestamps,
});

export const appSetting = sqliteTable('app_setting', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const backupLog = sqliteTable('backup_log', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  path: text('path').notNull(),
  sizeBytes: integer('size_bytes').default(0).notNull(),
  createdAt: integer('created_at').notNull(),
});

