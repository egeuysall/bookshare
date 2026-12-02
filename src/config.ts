export const APP_NAME = 'bookshare';
export const COUNTRY = 'US';

export const LIMITS = {
  cartBooks: 5,
  rolling30DayBooks: 15,
  holdMinutes: 30,
  holdMaxMinutes: 120,
  holdWarnMinutes: 5,
  maxPhotos: 6,
  maxPhotoBytes: 8 * 1024 * 1024,
  photoTypes: ['image/jpeg', 'image/png', 'image/webp'] as const,
  acceptDays: 3,
  assumedDeliveredReminderDay: 7,
  assumedDeliveredDay: 10,
  reviewWindowDays: 14,
  reviewReminderDay: 3,
  addressRetentionDays: 30,
  pickupMaxWrongCodes: 3,
  pickupLockMinutes: 60,
  autoApproveAfter: 3,
  minRatingCount: 3,
} as const;
