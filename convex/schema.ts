import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import {
  vAge, vArea, vBookStatus, vCarrier, vCondition, vDirection, vLanguage, vLedgerKind, vMethod,
  vOrderStatus, vReviewStatus, vSize, vSlot, vStatus,
} from './validators';

export default defineSchema({
  users: defineTable({
    tokenIdentifier: v.string(),
    clerkId: v.string(),
    displayName: v.string(),
    email: v.string(),
    area: v.optional(vArea),
    // Event type keys that the user turned off, per channel.
    mutedInApp: v.array(v.string()),
    mutedEmail: v.array(v.string()),
    banned: v.boolean(),
    approvedListings: v.number(),
    autoApproveRevoked: v.boolean(),
    supporterPublic: v.boolean(),
    createdAt: v.number(),
  }).index('by_token', ['tokenIdentifier']).index('by_clerkId', ['clerkId']).index('by_email', ['email']),

  // `sealed` is AES-GCM ciphertext of the address JSON.
  addresses: defineTable({
    ownerId: v.id('users'), label: v.string(), sealed: v.string(), isDefault: v.boolean(),
  }).index('by_owner', ['ownerId']),

  // Who uploaded each file. `usedAt` is set once something references it.
  uploads: defineTable({ storageId: v.id('_storage'), ownerId: v.id('users'), usedAt: v.optional(v.number()), createdAt: v.number() })
    .index('by_storageId', ['storageId'])
    .index('by_usedAt_and_createdAt', ['usedAt', 'createdAt']),

  organizations: defineTable({
    ownerId: v.id('users'), name: v.string(), type: v.string(),
    verifiedAt: v.optional(v.number()), clerkOrgId: v.optional(v.string()),
  }).index('by_owner', ['ownerId']).index('by_clerkOrg', ['clerkOrgId']),

  books: defineTable({
    giverId: v.id('users'),
    isbn: v.optional(v.string()),
    title: v.string(), author: v.string(), language: vLanguage,
    categories: v.array(v.string()), ageLevel: vAge, condition: vCondition,
    description: v.optional(v.string()),
    // R2 references or Convex file ids; see src/schema/photos.ts.
    photoIds: v.array(v.string()),
    weightOz: v.number(), size: vSize,
    quantityAvailable: v.number(),
    status: vBookStatus,
    statusBeforeWithdraw: v.optional(vBookStatus),
    rejectReason: v.optional(v.string()),
    canShip: v.boolean(), canPickup: v.boolean(),
    meetingPlaces: v.string(),
    pickupArea: v.optional(vArea),
    shipsFrom: vArea,
    giverPaysPostage: v.boolean(),
    searchText: v.string(),
    createdAt: v.number(),
  })
    .index('by_giver_and_createdAt', ['giverId', 'createdAt'])
    .index('by_status_and_createdAt', ['status', 'createdAt'])
    .searchIndex('search_text', { searchField: 'searchText', filterFields: ['status'] }),

  cartItems: defineTable({
    userId: v.id('users'), bookId: v.id('books'), quantity: v.number(), method: vMethod,
    holdExpiresAt: v.optional(v.number()), firstHeldAt: v.optional(v.number()),
    savedForLater: v.boolean(),
  })
    .index('by_user', ['userId'])
    .index('by_user_and_book', ['userId', 'bookId'])
    .index('by_holdExpiresAt', ['holdExpiresAt']),

  orders: defineTable({
    number: v.string(), receiverId: v.id('users'),
    addressSnapshot: v.optional(v.string()),
    shipToSummary: v.string(),
    idempotencyKey: v.string(), status: vOrderStatus, createdAt: v.number(),
    // Set once every shipment has ended; the address snapshot is deleted after this time.
    snapshotDeleteAt: v.optional(v.number()),
    searchTitles: v.string(),
  })
    .index('by_number', ['number'])
    .index('by_receiver_and_createdAt', ['receiverId', 'createdAt'])
    .index('by_createdAt', ['createdAt'])
    .index('by_snapshotDeleteAt', ['snapshotDeleteAt']),

  shipments: defineTable({
    orderId: v.id('orders'), giverId: v.id('users'), receiverId: v.id('users'),
    method: vMethod, status: vStatus, quantity: v.number(),
    giverPaysPostage: v.boolean(),
    estimatedPostageCents: v.number(), reservedCents: v.number(),
    actualPostageCents: v.optional(v.number()),
    carrier: v.optional(vCarrier), tracking: v.optional(v.string()),
    receiptId: v.optional(v.string()),
    pickupSlots: v.array(vSlot), chosenSlot: v.optional(vSlot),
    pickupNonce: v.optional(v.string()), pickupCodeHash: v.optional(v.string()),
    pickupWrongCount: v.number(), pickupLockedUntil: v.optional(v.number()),
    shippedAt: v.optional(v.number()), deliveredAt: v.optional(v.number()),
    completedAt: v.optional(v.number()), cancelReason: v.optional(v.string()),
    assumedDelivered: v.boolean(), deliveryReminded: v.boolean(), reviewReminded: v.boolean(),
    reviewClosesAt: v.optional(v.number()),
    statusAt: v.number(), createdAt: v.number(),
  })
    .index('by_order', ['orderId'])
    .index('by_giver_and_createdAt', ['giverId', 'createdAt'])
    .index('by_receiver_and_createdAt', ['receiverId', 'createdAt'])
    .index('by_status_and_createdAt', ['status', 'createdAt'])
    .index('by_status_and_statusAt', ['status', 'statusAt']),

  shipmentItems: defineTable({ shipmentId: v.id('shipments'), bookId: v.id('books'), quantity: v.number() })
    .index('by_shipment', ['shipmentId']),

  shipmentEvents: defineTable({
    shipmentId: v.id('shipments'), from: v.optional(vStatus), to: vStatus,
    actor: v.string(), actorId: v.optional(v.id('users')), note: v.optional(v.string()), createdAt: v.number(),
  }).index('by_shipment', ['shipmentId']),

  notifications: defineTable({
    userId: v.id('users'), type: v.string(), title: v.string(), href: v.string(),
    shipmentId: v.optional(v.id('shipments')), readAt: v.optional(v.number()), createdAt: v.number(),
  }).index('by_user_and_createdAt', ['userId', 'createdAt']).index('by_user_and_readAt', ['userId', 'readAt']),

  fundLedger: defineTable({
    kind: vLedgerKind, amountCents: v.number(), clerkPaymentId: v.optional(v.string()),
    shipmentId: v.optional(v.id('shipments')), note: v.string(), createdAt: v.number(),
  }).index('by_createdAt', ['createdAt']).index('by_payment', ['clerkPaymentId']).index('by_shipment', ['shipmentId']),

  // Cached sum of fundLedger, updated in the same transaction. Admin can verify it against the ledger.
  fundTotals: defineTable({ key: v.string(), balanceCents: v.number() }).index('by_key', ['key']),

  reimbursements: defineTable({
    giverId: v.id('users'), shipmentId: v.id('shipments'), amountCents: v.number(),
    paidAt: v.optional(v.number()), paidNote: v.optional(v.string()), voidedAt: v.optional(v.number()), createdAt: v.number(),
  }).index('by_paidAt', ['paidAt']).index('by_shipment', ['shipmentId']).index('by_giver', ['giverId']),

  postageRates: defineTable({ maxOz: v.number(), cents: v.number(), source: v.string(), effectiveFrom: v.string() })
    .index('by_maxOz', ['maxOz']),

  supporters: defineTable({
    clerkUserId: v.string(), planName: v.string(), status: v.string(), eventAt: v.optional(v.number()), updatedAt: v.number(),
  }).index('by_clerkUser', ['clerkUserId']).index('by_status', ['status']),

  sponsors: defineTable({
    clerkOrgId: v.string(), name: v.string(), logoId: v.optional(v.string()), url: v.string(),
    status: v.string(), planName: v.optional(v.string()), eventAt: v.optional(v.number()), approvedAt: v.optional(v.number()), displayOrder: v.number(),
  }).index('by_clerkOrg', ['clerkOrgId']).index('by_status', ['status']),

  webhookEvents: defineTable({
    provider: v.string(), eventId: v.string(), type: v.string(),
    receivedAt: v.number(), processedAt: v.optional(v.number()), result: v.string(),
  }).index('by_eventId', ['eventId']).index('by_receivedAt', ['receivedAt']),

  reviews: defineTable({
    shipmentId: v.id('shipments'), authorId: v.id('users'), subjectId: v.id('users'),
    direction: vDirection, stars: v.number(), text: v.optional(v.string()), tags: v.array(v.string()),
    status: vReviewStatus, hideReason: v.optional(v.string()),
    publishAt: v.number(), createdAt: v.number(),
  })
    .index('by_shipment', ['shipmentId'])
    .index('by_subject_and_status', ['subjectId', 'status'])
    .index('by_author', ['authorId'])
    .index('by_status', ['status'])
    .index('by_status_and_publishAt', ['status', 'publishAt']),

  reviewAggregates: defineTable({
    userId: v.id('users'), direction: vDirection, count: v.number(), starSum: v.number(),
  }).index('by_user_and_direction', ['userId', 'direction']),

  reports: defineTable({
    reporterId: v.optional(v.id('users')), targetType: v.string(), targetId: v.string(),
    reason: v.string(), status: v.string(), resolution: v.optional(v.string()), createdAt: v.number(),
  }).index('by_status_and_createdAt', ['status', 'createdAt']),

  limits: defineTable({ userId: v.id('users'), cartBooks: v.number(), rolling30DayBooks: v.number() })
    .index('by_user', ['userId']),

  auditLog: defineTable({
    actorId: v.id('users'), action: v.string(), target: v.string(),
    before: v.optional(v.string()), after: v.optional(v.string()), createdAt: v.number(),
  }).index('by_createdAt', ['createdAt']),

  emailEvents: defineTable({
    userId: v.id('users'), template: v.string(), subject: v.string(), body: v.string(), href: v.string(),
    status: v.string(), createdAt: v.number(),
  }).index('by_status_and_createdAt', ['status', 'createdAt']),

  idempotencyKeys: defineTable({ userId: v.id('users'), key: v.string(), orderNumber: v.string(), createdAt: v.number() })
    .index('by_user_and_key', ['userId', 'key']),

  isbnCache: defineTable({
    isbn: v.string(), title: v.string(), author: v.string(), source: v.string(), fetchedAt: v.number(),
  }).index('by_isbn', ['isbn']),
});
