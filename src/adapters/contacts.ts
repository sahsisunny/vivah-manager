import { Contact, ContactField, ContactsSortOrder, requestPermissionsAsync } from 'expo-contacts';
import { normalizeIndianPhone } from '@/utils/phone';

export interface PhoneContactItem {
  id: string;
  name: string;
  phone: string;
  isValidIndian: boolean;
}

export async function fetchPhoneContacts(): Promise<{
  granted: boolean;
  contacts: PhoneContactItem[];
}> {
  const { status } = await requestPermissionsAsync();
  if (status !== 'granted') {
    return { granted: false, contacts: [] };
  }

  const data = await Contact.getAllDetails(
    [ContactField.FULL_NAME, ContactField.PHONES] as const,
    { sortOrder: ContactsSortOrder.GivenName },
  );

  const results: PhoneContactItem[] = [];
  for (const c of data) {
    const name = (c.fullName ?? '').trim();
    const rawNumber = c.phones?.[0]?.number ?? '';
    if (!name || !rawNumber) continue;
    const norm = normalizeIndianPhone(rawNumber);
    results.push({
      id: c.id,
      name,
      phone: norm.isValid ? norm.normalized : rawNumber.trim(),
      isValidIndian: norm.isValid,
    });
  }

  return { granted: true, contacts: results };
}

