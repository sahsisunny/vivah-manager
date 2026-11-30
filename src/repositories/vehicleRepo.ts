import { getSetting, setSetting } from './weddingRepo';
import { ulid } from '@/utils/ids';

export interface VehicleItem {
  id: string;
  name: string;
  vehicleNumber: string;
  driverName: string;
  driverPhone: string;
  purpose: string;
  departureNote: string;
  capacity: string;
}

export type UpsertVehicleInput = Omit<VehicleItem, 'id'> & { id?: string };

function vehiclesKey(weddingId: string): string {
  return `vehicles_${weddingId}`;
}

export async function listVehicles(weddingId: string): Promise<VehicleItem[]> {
  const raw = await getSetting(vehiclesKey(weddingId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VehicleItem[]) : [];
  } catch {
    return [];
  }
}

export async function saveVehicles(
  weddingId: string,
  vehicles: VehicleItem[]
): Promise<void> {
  await setSetting(vehiclesKey(weddingId), JSON.stringify(vehicles));
}

export async function upsertVehicle(
  weddingId: string,
  input: UpsertVehicleInput
): Promise<VehicleItem[]> {
  const existing = await listVehicles(weddingId);
  const item: VehicleItem = {
    id: input.id ?? ulid(),
    name: input.name.trim(),
    vehicleNumber: input.vehicleNumber.trim().toUpperCase(),
    driverName: input.driverName.trim(),
    driverPhone: input.driverPhone.trim(),
    purpose: input.purpose.trim(),
    departureNote: input.departureNote.trim(),
    capacity: input.capacity.trim(),
  };

  const hasMatch = input.id ? existing.some((v) => v.id === input.id) : false;
  const next = hasMatch
    ? existing.map((v) => (v.id === input.id ? item : v))
    : [...existing, item];

  await saveVehicles(weddingId, next);
  return next;
}

export async function deleteVehicle(
  weddingId: string,
  id: string
): Promise<VehicleItem[]> {
  const existing = await listVehicles(weddingId);
  const next = existing.filter((v) => v.id !== id);
  await saveVehicles(weddingId, next);
  return next;
}
