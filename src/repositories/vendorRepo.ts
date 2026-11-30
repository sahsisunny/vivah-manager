import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import { expense, vendor } from '@/db/schema';
import { ulid } from '@/utils/ids';
import { getSetting, setSetting } from './weddingRepo';

export interface ServiceTypeOption {
  key: string;
  label: string;
}

export const DEFAULT_SERVICE_TYPES: ServiceTypeOption[] = [
  { key: 'tent', label: 'Tent' },
  { key: 'dj', label: 'DJ' },
  { key: 'band', label: 'Band' },
  { key: 'photo', label: 'Photo' },
  { key: 'halwai', label: 'Halwai' },
  { key: 'decorator', label: 'Decorator' },
  { key: 'priest', label: 'Priest' },
  { key: 'transport', label: 'Transport' },
  { key: 'other', label: 'Other' },
];

export async function listServiceTypes(
  weddingId: string
): Promise<ServiceTypeOption[]> {
  const raw = await getSetting(`vendor_service_types_${weddingId}`);
  if (!raw) return DEFAULT_SERVICE_TYPES;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : DEFAULT_SERVICE_TYPES;
  } catch {
    return DEFAULT_SERVICE_TYPES;
  }
}

export async function saveServiceTypes(
  weddingId: string,
  types: ServiceTypeOption[]
): Promise<void> {
  await setSetting(`vendor_service_types_${weddingId}`, JSON.stringify(types));
}

export type VendorRow = typeof vendor.$inferSelect;

export interface CreateVendorInput {
  name: string;
  serviceType?: string | null;
  phone?: string | null;
  altPhone?: string | null;
  address?: string | null;
  rating?: number | null;
  notes?: string | null;
  importBatchId?: string | null;
}

export type UpdateVendorInput = Partial<CreateVendorInput>;

export async function listVendors(
  weddingId: string,
  serviceType?: string
): Promise<VendorRow[]> {
  const conditions = [
    eq(vendor.weddingId, weddingId),
    isNull(vendor.deletedAt),
  ];

  if (serviceType) {
    conditions.push(eq(vendor.serviceType, serviceType));
  }

  return db
    .select()
    .from(vendor)
    .where(and(...conditions))
    .orderBy(asc(vendor.name))
    .all();
}

export async function getVendor(id: string): Promise<VendorRow | undefined> {
  return db
    .select()
    .from(vendor)
    .where(and(eq(vendor.id, id), isNull(vendor.deletedAt)))
    .get();
}

export async function createVendor(
  weddingId: string,
  data: CreateVendorInput
): Promise<VendorRow> {
  const now = Date.now();
  return db
    .insert(vendor)
    .values({
      id: ulid(),
      weddingId,
      name: data.name,
      serviceType: data.serviceType ?? null,
      phone: data.phone ?? null,
      altPhone: data.altPhone ?? null,
      address: data.address ?? null,
      rating: data.rating ?? null,
      notes: data.notes ?? null,
      importBatchId: data.importBatchId ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .get();
}

export async function updateVendor(
  id: string,
  data: UpdateVendorInput
): Promise<VendorRow | undefined> {
  const now = Date.now();
  return db
    .update(vendor)
    .set({
      ...data,
      updatedAt: now,
    })
    .where(and(eq(vendor.id, id), isNull(vendor.deletedAt)))
    .returning()
    .get();
}

export async function softDeleteVendor(id: string): Promise<void> {
  const now = Date.now();
  db.transaction((tx) => {
    // Clear vendorId on linked expenses rather than deleting expenses
    tx.update(expense)
      .set({ vendorId: null, updatedAt: now })
      .where(and(eq(expense.vendorId, id), isNull(expense.deletedAt)))
      .run();

    tx.update(vendor)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(vendor.id, id), isNull(vendor.deletedAt)))
      .run();
  });
}
