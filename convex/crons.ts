import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';

const crons = cronJobs();
crons.interval('release expired cart holds', { minutes: 5 }, internal.cart.sweep, {});
crons.interval('cancel unanswered orders', { minutes: 30 }, internal.jobs.acceptanceTimeout, {});
crons.interval('advance funding queue', { minutes: 15 }, internal.jobs.fundingQueue, {});
crons.interval('delivery reminders and assumed delivery', { hours: 1 }, internal.jobs.deliveryFollowUp, {});
crons.interval('review reminders and window close', { hours: 1 }, internal.jobs.reviewWindows, {});
crons.interval('delete old address snapshots', { hours: 24 }, internal.jobs.addressCleanup, {});
crons.interval('delete unused uploads', { hours: 24 }, internal.jobs.orphanUploads, {});
export default crons;
