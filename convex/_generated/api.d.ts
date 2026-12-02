/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as billing from "../billing.js";
import type * as books from "../books.js";
import type * as bulk from "../bulk.js";
import type * as cart from "../cart.js";
import type * as community from "../community.js";
import type * as crons from "../crons.js";
import type * as emailCheck from "../emailCheck.js";
import type * as emailData from "../emailData.js";
import type * as emailSend from "../emailSend.js";
import type * as http from "../http.js";
import type * as isbn from "../isbn.js";
import type * as jobs from "../jobs.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_crypto from "../lib/crypto.js";
import type * as lib_files from "../lib/files.js";
import type * as lib_fund from "../lib/fund.js";
import type * as lib_notify from "../lib/notify.js";
import type * as lib_rate from "../lib/rate.js";
import type * as lib_transition from "../lib/transition.js";
import type * as lib_views from "../lib/views.js";
import type * as notifications from "../notifications.js";
import type * as orders from "../orders.js";
import type * as rates from "../rates.js";
import type * as reviews from "../reviews.js";
import type * as seed from "../seed.js";
import type * as shipments from "../shipments.js";
import type * as users from "../users.js";
import type * as validators from "../validators.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  billing: typeof billing;
  books: typeof books;
  bulk: typeof bulk;
  cart: typeof cart;
  community: typeof community;
  crons: typeof crons;
  emailCheck: typeof emailCheck;
  emailData: typeof emailData;
  emailSend: typeof emailSend;
  http: typeof http;
  isbn: typeof isbn;
  jobs: typeof jobs;
  "lib/auth": typeof lib_auth;
  "lib/crypto": typeof lib_crypto;
  "lib/files": typeof lib_files;
  "lib/fund": typeof lib_fund;
  "lib/notify": typeof lib_notify;
  "lib/rate": typeof lib_rate;
  "lib/transition": typeof lib_transition;
  "lib/views": typeof lib_views;
  notifications: typeof notifications;
  orders: typeof orders;
  rates: typeof rates;
  reviews: typeof reviews;
  seed: typeof seed;
  shipments: typeof shipments;
  users: typeof users;
  validators: typeof validators;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
