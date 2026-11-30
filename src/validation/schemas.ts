import { z } from 'zod';

export const eventSchema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(80, 'Max 80 characters'),
    titleHi: z.string().trim().max(80).optional().nullable(),
    startAt: z.number().int(),
    endAt: z.number().int(),
    allDay: z.boolean().default(false),
    venueName: z.string().trim().max(120).optional().nullable(),
    venueAddress: z.string().trim().max(240).optional().nullable(),
    mapUrl: z
      .string()
      .trim()
      .refine((v) => !v || v.startsWith('http') || v.startsWith('geo:'), {
        message: 'Map link must start with http or geo:',
      })
      .optional()
      .nullable(),
    muhuratAt: z.number().int().optional().nullable(),
    muhuratNote: z.string().trim().max(120).optional().nullable(),
    ownerMemberId: z.string().optional().nullable(),
    color: z.string().optional().nullable(),
    notes: z.string().trim().max(1000).optional().nullable(),
  })
  .refine((d) => d.allDay || d.endAt > d.startAt, {
    message: 'End time must be after start time',
    path: ['endAt'],
  });

export const expenseSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120),
  categoryId: z.string().min(1, 'Category is required'),
  vendorId: z.string().optional().nullable(),
  eventId: z.string().optional().nullable(),
  totalPaise: z.number().int().min(0, 'Amount must be 0 or more'),
  dueOn: z.number().int().optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const paymentSchema = z.object({
  expenseId: z.string().min(1),
  amountPaise: z.number().int().positive('Amount must be greater than 0'),
  mode: z.enum(['cash', 'upi', 'cheque', 'bank', 'other']),
  paidOn: z.number().int(),
  paidByMemberId: z.string().optional().nullable(),
  reference: z.string().trim().max(100).optional().nullable(),
  note: z.string().trim().max(300).optional().nullable(),
  receiptPath: z.string().optional().nullable(),
});

export const guestSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  phone: z.string().trim().max(20).optional().nullable(),
  relation: z.string().trim().max(80).optional().nullable(),
  village: z.string().trim().max(100).optional().nullable(),
  side: z.enum(['ladki', 'ladka']).default('ladki'),
  partySize: z.number().int().min(1, 'At least 1 person').default(1),
  rsvp: z.enum(['pending', 'confirmed', 'declined']).default('pending'),
  stayUnitId: z.string().optional().nullable(),
  pickupNote: z.string().trim().max(200).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const vyavharSchema = z
  .object({
    personName: z.string().trim().min(1, 'Person name is required').max(120),
    village: z.string().trim().max(100).optional().nullable(),
    relation: z.string().trim().max(80).optional().nullable(),
    phone: z.string().trim().max(20).optional().nullable(),
    direction: z.enum(['received', 'given']),
    kind: z.enum(['cash', 'gift']),
    amountPaise: z.number().int().min(0).default(0),
    giftDesc: z.string().trim().max(200).optional().nullable(),
    entryDate: z.number().int().optional().nullable(),
    eventId: z.string().optional().nullable(),
    notes: z.string().trim().max(300).optional().nullable(),
  })
  .refine((d) => d.kind === 'gift' || d.amountPaise > 0, {
    message: 'Cash entry requires amount greater than 0',
    path: ['amountPaise'],
  });

export const vendorSchema = z.object({
  name: z.string().trim().min(1, 'Vendor name is required').max(120),
  serviceType: z.string().trim().max(60).optional().nullable(),
  phone: z.string().trim().max(20).optional().nullable(),
  altPhone: z.string().trim().max(20).optional().nullable(),
  address: z.string().trim().max(240).optional().nullable(),
  rating: z.number().int().min(1).max(5).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const groceryItemSchema = z.object({
  listId: z.string().min(1),
  name: z.string().trim().min(1, 'Item name is required').max(120),
  nameHi: z.string().trim().max(120).optional().nullable(),
  qty: z.number().positive('Quantity must be greater than 0'),
  unit: z.string().trim().max(30).optional().nullable(),
  ratePaise: z.number().int().min(0).default(0),
  assigneeMemberId: z.string().optional().nullable(),
  vendorId: z.string().optional().nullable(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const taskSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(160),
  notes: z.string().trim().max(500).optional().nullable(),
  dueAt: z.number().int().optional().nullable(),
  status: z.enum(['todo', 'doing', 'done']).default('todo'),
  priority: z.number().int().min(1).max(3).default(2),
  assigneeMemberId: z.string().optional().nullable(),
  eventId: z.string().optional().nullable(),
});

