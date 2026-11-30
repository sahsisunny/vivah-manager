import { getSetting, setSetting } from '@/repositories/weddingRepo';

export interface GuestMeta {
  cardGiven?: boolean;
  arrived?: boolean;
}

export type GuestMetaField = 'cardGiven' | 'arrived';

function metaKey(weddingId: string): string {
  return `guest_meta_${weddingId}`;
}

export async function getGuestMetaMap(
  weddingId: string
): Promise<Record<string, GuestMeta>> {
  const raw = await getSetting(metaKey(weddingId));
  if (!raw) return {};

  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, GuestMeta>;
    }
    return {};
  } catch {
    return {};
  }
}

export async function toggleGuestMeta(
  weddingId: string,
  guestId: string,
  field: GuestMetaField
): Promise<Record<string, GuestMeta>> {
  const currentMap = await getGuestMetaMap(weddingId);
  const existing = currentMap[guestId] ?? {};
  const nextMap: Record<string, GuestMeta> = {
    ...currentMap,
    [guestId]: {
      ...existing,
      [field]: !existing[field],
    },
  };

  await setSetting(metaKey(weddingId), JSON.stringify(nextMap));
  return nextMap;
}
