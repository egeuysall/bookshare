"use node";

import { v } from 'convex/values';
import { render } from '@react-email/render';
import { createElement } from 'react';
import { Resend } from 'resend';
import { internalAction } from './_generated/server';
import { NotificationEmail } from '../src/emails/notification';

/**
 * Operator check, run from the CLI only: sends one test email with the deployment's own settings.
 * npx convex run emailCheck:send '{"to":"delivered@resend.dev"}'
 */
export const send = internalAction({
  args: { to: v.string() },
  handler: async (_ctx, args): Promise<{ ok: boolean; id?: string; error?: string }> => {
    const key = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;
    if (!key || !from) return { ok: false, error: 'RESEND_API_KEY or EMAIL_FROM is not set' };
    const element = createElement(NotificationEmail, {
      title: 'bookshare test email',
      body: 'Email sending works on this deployment.',
      url: process.env.SITE_URL ?? 'http://localhost:3000',
    });
    const { data, error } = await new Resend(key).emails.send({
      from,
      to: args.to,
      subject: 'bookshare test email',
      html: await render(element),
      text: await render(element, { plainText: true }),
    });
    return error ? { ok: false, error: error.message } : { ok: true, id: data?.id };
  },
});
