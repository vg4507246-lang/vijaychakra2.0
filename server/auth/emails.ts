import crypto from 'node:crypto';
import { getAuthConfig } from './config';
import { escapeHtml, hashIdentifierForLog } from './security';
import { authStore } from './store';
import { maskEmail } from '../../src/utils/authValidation';

export interface EmailMessage {
  to: string;
  subject: string;
  purpose:
    | 'verify_email'
    | 'reset_password'
    | 'new_device_login'
    | 'password_changed'
    | 'two_factor_enabled'
    | 'two_factor_disabled'
    | 'email_changed';
  html: string;
  text: string;
  actionUrl?: string;
}

function wrapEmailHtml(title: string, bodyParagraphs: string[], cta?: { label: string; url: string }, footerNote?: string): string {
  const safeTitle = escapeHtml(title);
  const body = bodyParagraphs
    .map((p) => `<p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#27272a;">${escapeHtml(p)}</p>`)
    .join('');
  const ctaHtml = cta
    ? `<p style="margin:22px 0;"><a href="${escapeHtml(cta.url)}" style="display:inline-block;padding:12px 22px;background:#f97316;color:#09090b;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">${escapeHtml(cta.label)}</a></p>
       <p style="margin:0 0 14px 0;font-size:12px;color:#52525b;word-break:break-all;">Or copy this link: ${escapeHtml(cta.url)}</p>`
    : '';
  const footer = escapeHtml(
    footerNote || 'If you did not request this email, you can safely ignore it. Never share verification or reset links.',
  );

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${safeTitle}</title></head>
<body style="margin:0;padding:24px;background:#f4f5f7;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="padding:20px 28px;background:#090a0d;color:#ffffff;font-size:16px;font-weight:700;letter-spacing:-0.01em;">
        VijayChakra <span style="color:#a1a1aa;font-weight:400;font-size:12px;margin-left:8px;">One Platform. Every Tool.</span>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 16px 0;font-size:20px;line-height:1.3;color:#09090b;">${safeTitle}</h1>
        ${body}
        ${ctaHtml}
        <hr style="border:none;border-top:1px solid #e4e4e7;margin:24px 0 16px 0;">
        <p style="margin:0;font-size:12px;line-height:1.5;color:#71717a;">${footer}</p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildVerificationEmail(to: string, verifyUrl: string): EmailMessage {
  return {
    to,
    purpose: 'verify_email',
    subject: 'Verify your VijayChakra email address',
    actionUrl: verifyUrl,
    html: wrapEmailHtml(
      'Verify your email address',
      [
        'Thanks for creating a VijayChakra Universal Tools account.',
        'Confirm your email address to unlock saved cloud projects, billing, and security controls. This link expires in 24 hours and can only be used once.',
      ],
      { label: 'Verify Email', url: verifyUrl },
    ),
    text: `Verify your VijayChakra email address\n\nOpen this single-use link (expires in 24 hours):\n${verifyUrl}\n\nIf you did not create this account, ignore this email.`,
  };
}

export function buildPasswordResetEmail(to: string, resetUrl: string): EmailMessage {
  return {
    to,
    purpose: 'reset_password',
    subject: 'Reset your VijayChakra password',
    actionUrl: resetUrl,
    html: wrapEmailHtml(
      'Reset your password',
      [
        'We received a request to reset the password for your VijayChakra account.',
        'This single-use link expires in 30 minutes. Completing a password reset signs out all active sessions on every device.',
      ],
      { label: 'Reset Password', url: resetUrl },
    ),
    text: `Reset your VijayChakra password\n\nOpen this single-use link (expires in 30 minutes):\n${resetUrl}\n\nIf you did not request a reset, ignore this email. Your password has not been changed.`,
  };
}

export function buildSecurityAlertEmail(params: {
  to: string;
  purpose: EmailMessage['purpose'];
  subject: string;
  title: string;
  summary: string;
  deviceLabel: string;
  securityUrl: string;
}): EmailMessage {
  const timeUtc = new Date().toUTCString();
  return {
    to: params.to,
    purpose: params.purpose,
    subject: params.subject,
    actionUrl: params.securityUrl,
    html: wrapEmailHtml(
      params.title,
      [
        params.summary,
        `Device: ${params.deviceLabel}`,
        `Time: ${timeUtc}`,
        'If this was not you, open your account security page immediately, change your password, and sign out of all devices.',
      ],
      { label: 'Review Account Security', url: params.securityUrl },
    ),
    text: `${params.title}\n\n${params.summary}\nDevice: ${params.deviceLabel}\nTime: ${timeUtc}\n\nReview security: ${params.securityUrl}`,
  };
}

export async function sendTransactionalEmail(
  message: EmailMessage,
): Promise<{ delivered: boolean; mode: string }> {
  const cfg = getAuthConfig();

  if (cfg.emailProvider === 'resend' && process.env.RESEND_API_KEY?.trim()) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: cfg.emailFrom,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
        }),
      });
      return { delivered: res.ok, mode: 'resend' };
    } catch {
      return { delivered: false, mode: 'resend_error' };
    }
  }

  if (cfg.emailProvider === 'sendgrid' && process.env.SENDGRID_API_KEY?.trim()) {
    try {
      const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.SENDGRID_API_KEY.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: message.to }] }],
          from: { email: cfg.emailFrom.replace(/.*<|>.*$/g, '').trim() || 'no-reply@vijaychakra.local' },
          subject: message.subject,
          content: [
            { type: 'text/plain', value: message.text },
            { type: 'text/html', value: message.html },
          ],
        }),
      });
      return { delivered: res.ok, mode: 'sendgrid' };
    } catch {
      return { delivered: false, mode: 'sendgrid_error' };
    }
  }

  // Dev/preview fallback: record strictly masked metadata in memory (never log tokens/passwords/full email)
  if (!cfg.isProd) {
    authStore.recordDevOutbox({
      id: `mail_${crypto.randomBytes(6).toString('hex')}`,
      toMasked: maskEmail(message.to),
      toHash: hashIdentifierForLog(message.to),
      subject: message.subject,
      purpose: message.purpose,
      actionUrl: message.actionUrl,
      createdAt: new Date().toISOString(),
    });
  }

  return { delivered: false, mode: cfg.emailProvider };
}
