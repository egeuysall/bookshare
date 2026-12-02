/** Notification event types, shared by preferences UI and the server. */
export const EVENT_TYPES = {
  welcome: 'Welcome',
  listing: 'Listing review',
  new_order: 'New orders to fulfill',
  order_progress: 'Order progress',
  cancelled: 'Cancellations',
  problem: 'Problem reports',
  reviews: 'Reviews',
  support: 'Support plan',
} as const;
export type EventType = keyof typeof EVENT_TYPES;
