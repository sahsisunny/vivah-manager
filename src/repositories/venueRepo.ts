import { getSetting, setSetting } from './weddingRepo';
import { ulid } from '@/utils/ids';

export type VenueMode = 'single' | 'multiple';

export interface SavedVenue {
  id: string;
  name: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  isPrimary?: boolean;
}

function venuesKey(weddingId: string): string {
  return `venues_${weddingId}`;
}

function venueModeKey(weddingId: string): string {
  return `venue_mode_${weddingId}`;
}

export function buildVenueMapUrl(
  lat?: number | null,
  lng?: number | null,
  name?: string | null
): string | null {
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)
  ) {
    const q = encodeURIComponent(name?.trim() ? `${lat},${lng} (${name.trim()})` : `${lat},${lng}`);
    return `https://maps.google.com/?q=${q}`;
  }
  return null;
}

export async function getVenueMode(weddingId: string): Promise<VenueMode> {
  const raw = await getSetting(venueModeKey(weddingId));
  return raw === 'multiple' ? 'multiple' : 'single';
}

export async function setVenueMode(
  weddingId: string,
  mode: VenueMode
): Promise<void> {
  await setSetting(venueModeKey(weddingId), mode);
}

export async function listVenues(weddingId: string): Promise<SavedVenue[]> {
  const raw = await getSetting(venuesKey(weddingId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveVenues(
  weddingId: string,
  venues: SavedVenue[]
): Promise<void> {
  await setSetting(venuesKey(weddingId), JSON.stringify(venues));
}

export async function upsertVenue(
  weddingId: string,
  input: Omit<SavedVenue, 'id'> & { id?: string }
): Promise<SavedVenue[]> {
  const existing = await listVenues(weddingId);
  const mode = await getVenueMode(weddingId);

  const item: SavedVenue = {
    id: input.id ?? ulid(),
    name: input.name.trim(),
    address: input.address?.trim() || null,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    isPrimary: input.isPrimary ?? existing.length === 0,
  };

  let next: SavedVenue[];
  if (mode === 'single') {
    next = [{ ...item, isPrimary: true }];
  } else if (input.id) {
    next = existing.map((v) => (v.id === input.id ? item : v));
  } else {
    next = [...existing, item];
  }

  await saveVenues(weddingId, next);
  return next;
}

export async function deleteVenue(
  weddingId: string,
  venueId: string
): Promise<SavedVenue[]> {
  const existing = await listVenues(weddingId);
  const next = existing.filter((v) => v.id !== venueId);
  await saveVenues(weddingId, next);
  return next;
}

