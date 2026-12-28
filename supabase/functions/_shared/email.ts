const RESEND_API = 'https://api.resend.com/emails';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}

export async function sendEmail(payload: EmailPayload): Promise<{ ok: boolean; error?: string }> {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('RESEND_FROM_EMAIL') || 'Tryst <onboarding@resend.dev>';

  if (!apiKey) {
    return { ok: false, error: 'RESEND_API_KEY is not configured' };
  }

  try {
    const res = await fetch(RESEND_API, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from,
        to: [payload.to],
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        reply_to: payload.replyTo
      })
    });

    if (!res.ok) {
      const body = await res.text();
      return { ok: false, error: `Resend ${res.status}: ${body.slice(0, 400)}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Email request failed' };
  }
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function appUrl(path = ''): string {
  const base = (Deno.env.get('APP_URL') || 'https://tryst.app').replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export function wrapEmail(title: string, lines: string[], ctaPath = '/', ctaLabel = 'Open Tryst'): string {
  const paragraphs = lines
    .map((line) => `<p style="margin:0 0 12px;line-height:1.6;color:#3a3330;">${escapeHtml(line)}</p>`)
    .join('');
  return `<!doctype html>
<html><body style="margin:0;padding:24px;background:#FBF8F3;font-family:Georgia,'Times New Roman',serif;">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:24px;padding:32px;border:1px solid #EFE6DA;">
    <p style="margin:0 0 4px;font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:#B76E79;font-family:Arial,sans-serif;">Tryst</p>
    <h1 style="margin:0 0 20px;font-size:26px;font-weight:600;color:#2F2A28;">${escapeHtml(title)}</h1>
    ${paragraphs}
    <a href="${escapeHtml(appUrl(ctaPath))}" style="display:inline-block;margin-top:12px;padding:12px 22px;border-radius:999px;background:#B76E79;color:#ffffff;text-decoration:none;font-family:Arial,sans-serif;font-size:14px;">${escapeHtml(ctaLabel)}</a>
    <p style="margin:28px 0 0;font-size:12px;color:#857A74;font-family:Arial,sans-serif;">Two hearts. Countless places. One story.</p>
  </div>
</body></html>`;
}

export function securityAlertEmail(params: {
  accountEmail: string;
  device: string;
  browser: string;
  os: string;
  time: string;
  eventLabel: string;
}): { subject: string; html: string; text: string } {
  const subject = 'Tryst Security Alert — New Login Detected';
  const lines = [
    params.eventLabel,
    `Account: ${params.accountEmail}`,
    `Device: ${params.device}`,
    `Browser: ${params.browser}${params.os ? ` on ${params.os}` : ''}`,
    `Time: ${params.time}`,
    'If this was not you, review your active sessions and revoke suspicious access immediately.'
  ];
  return {
    subject,
    html: wrapEmail('New login detected', lines, '/security', 'Review active sessions'),
    text: lines.join('\n')
  };
}

export function notificationEmail(params: {
  title: string;
  body: string;
  recipientName?: string;
  link?: string;
  ctaLabel?: string;
}): { subject: string; html: string; text: string } {
  const greeting = params.recipientName ? `Hi ${params.recipientName},` : 'Hello,';
  const lines = [greeting, params.body, 'Open Tryst to see what is waiting for you.'];
  return {
    subject: params.title,
    html: wrapEmail(params.title, lines, params.link || '/', params.ctaLabel || 'Open Tryst'),
    text: lines.join('\n')
  };
}
