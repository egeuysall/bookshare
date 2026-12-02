"use node";

import { v } from 'convex/values';
import { render } from '@react-email/render';
import { createElement } from 'react';
import { Resend } from 'resend';
import { internal } from './_generated/api';
import { internalAction } from './_generated/server';
import { NotificationEmail } from '../src/emails/notification';

/** Renders HTML and plain text, then sends through Resend. Without keys it records test mode. */
export const send = internalAction({
  args: { id: v.id('emailEvents') },
  handler: async (ctx, args) => {
    const data = await ctx.runQuery(internal.emailData.get, args);
    if (!data) return null;
    const key = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;
    const siteUrl = process.env.SITE_URL ?? 'http://localhost:3000';
    try {
      const element = createElement(NotificationEmail, { title: data.subject, body: data.body, url: `${siteUrl}${data.href}` });
      const html = await render(element);
      const text = await render(element, { plainText: true });
      // Reserved example domains would only bounce and hurt the sending domain's reputation.
      if (/@example\.(com|org|net)$/i.test(data.to)) {
        await ctx.runMutation(internal.emailData.mark, { id: args.id, status: 'skipped_test_address' });
        return null;
      }
      if (!key || !from) {
        await ctx.runMutation(internal.emailData.mark, { id: args.id, status: 'test_mode_not_sent' });
        return null;
      }
      const { error } = await new Resend(key).emails.send({ from, to: data.to, subject: data.subject, html, text });
      await ctx.runMutation(internal.emailData.mark, { id: args.id, status: error ? 'failed' : 'sent' });
    } catch {
      await ctx.runMutation(internal.emailData.mark, { id: args.id, status: 'failed' });
    }
    return null;
  },
});
