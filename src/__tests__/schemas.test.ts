/// <reference types="jest" />
import {
  eventSchema,
  expenseSchema,
  groceryItemSchema,
  guestSchema,
  paymentSchema,
  taskSchema,
  vendorSchema,
  vyavharSchema,
} from '@/validation/schemas';

describe('Zod Validation Schemas', () => {
  test('eventSchema rejects endAt <= startAt unless allDay', () => {
    const invalid = eventSchema.safeParse({
      title: 'Haldi',
      startAt: 2000,
      endAt: 1000,
      allDay: false,
    });
    expect(invalid.success).toBe(false);

    const validAllDay = eventSchema.safeParse({
      title: 'Haldi',
      startAt: 2000,
      endAt: 1000,
      allDay: true,
    });
    expect(validAllDay.success).toBe(true);
  });

  test('eventSchema validates mapUrl prefix', () => {
    const badMap = eventSchema.safeParse({
      title: 'Baraat',
      startAt: 1000,
      endAt: 2000,
      mapUrl: 'ftp://bad.url',
    });
    expect(badMap.success).toBe(false);

    const goodGeo = eventSchema.safeParse({
      title: 'Baraat',
      startAt: 1000,
      endAt: 2000,
      mapUrl: 'geo:25.5941,85.1376',
    });
    expect(goodGeo.success).toBe(true);
  });

  test('vyavharSchema requires positive amount for cash but allows 0 for gift', () => {
    const badCash = vyavharSchema.safeParse({
      personName: 'Ramesh Ji',
      direction: 'received',
      kind: 'cash',
      amountPaise: 0,
    });
    expect(badCash.success).toBe(false);

    const goodGift = vyavharSchema.safeParse({
      personName: 'Ramesh Ji',
      direction: 'received',
      kind: 'gift',
      amountPaise: 0,
      giftDesc: 'Silver Coin',
    });
    expect(goodGift.success).toBe(true);
  });

  test('expenseSchema, paymentSchema, guestSchema, vendorSchema, groceryItemSchema, taskSchema', () => {
    expect(
      expenseSchema.safeParse({ title: 'Tent', categoryId: 'cat1', totalPaise: 500000 }).success
    ).toBe(true);
    expect(
      paymentSchema.safeParse({
        expenseId: 'exp1',
        amountPaise: 0,
        mode: 'upi',
        paidOn: Date.now(),
      }).success
    ).toBe(false);
    expect(guestSchema.safeParse({ name: 'Suresh', partySize: 3 }).success).toBe(true);
    expect(vendorSchema.safeParse({ name: 'Maurya Tent', rating: 6 }).success).toBe(false);
    expect(groceryItemSchema.safeParse({ listId: 'l1', name: 'Ghee', qty: 5 }).success).toBe(true);
    expect(taskSchema.safeParse({ title: 'Book Pandit Ji', priority: 1 }).success).toBe(true);
  });
});

