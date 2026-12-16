/**
 * Real Gmail API client-side sender for "The Witnesses — The 5th Annual Computing Competition".
 * Sends branded HTML + plain-text emails from "The Witnesses" <mind.format2@gmail.com>
 * using the user's in-memory Google Workspace OAuth access token (gmail.send scope).
 */

export const GMAIL_SENDER_NAME = 'The Witnesses';
export const GMAIL_SENDER_EMAIL = 'mind.format2@gmail.com';

export interface SendGmailPayload {
  accessToken: string;
  to: string;
  bcc?: string[];
  subject: string;
  plainText: string;
  htmlBody?: string;
  replyTo?: string;
  senderEmail?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toBase64Utf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function toBase64UrlUtf8(input: string): string {
  return toBase64Utf8(input).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function encodeMimeHeader(value: string): string {
  // Keep pure ASCII short headers clean; encode non-ASCII safely per RFC 2047
  if (/^[\x20-\x7E]*$/.test(value)) {
    return value.replace(/[\r\n]+/g, ' ').trim();
  }
  return `=?UTF-8?B?${toBase64Utf8(value.replace(/[\r\n]+/g, ' ').trim())}?=`;
}

function sanitizeAddress(addr: string): string {
  return addr.replace(/[\r\n<>"]/g, '').trim();
}

/**
 * Wraps plain-text email prose into a clean Newton Heritage Navy & Gold HTML email.
 * Auto-links https:// URLs safely without raw HTML injection.
 */
export function buildBrandedHtmlEmail(params: {
  subject: string;
  bodyText: string;
  categoryKicker?: string;
  actionUrl?: string;
  actionLabel?: string;
}): string {
  const kicker = escapeHtml(
    params.categoryKicker || 'THE 5TH ANNUAL COMPUTING COMPETITION · HOSTED BY NIS WEST BAY',
  );
  const safeSubject = escapeHtml(params.subject);

  const paragraphs = params.bodyText
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const escaped = escapeHtml(block)
        .replace(
          /(https?:\/\/[^\s<]+)/g,
          '<a href="$1" style="color:#8C6508;text-decoration:underline;word-break:break-all;">$1</a>',
        )
        .replace(/\n/g, '<br />');
      return `<p style="margin:0 0 14px 0;color:#1E293B;font-size:14px;line-height:1.65;">${escaped}</p>`;
    })
    .join('');

  const ctaHtml =
    params.actionUrl && /^https?:\/\//i.test(params.actionUrl)
      ? `<div style="margin:22px 0;">
          <a href="${escapeHtml(params.actionUrl)}" style="display:inline-block;background-color:#0F1D3A;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13px;padding:12px 22px;border-radius:8px;border:1px solid #C99A2E;">
            ${escapeHtml(params.actionLabel || 'Open Competition Portal')}
          </a>
        </div>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:24px 12px;background-color:#F4F7FB;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background-color:#FFFFFF;border:1px solid #CBD5E1;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background-color:#0F1D3A;padding:22px 28px;border-bottom:3px solid #C99A2E;">
        <p style="margin:0;font-size:10px;letter-spacing:1.4px;text-transform:uppercase;color:#EAD7A4;font-weight:700;">
          ${kicker}
        </p>
        <h1 style="margin:6px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-size:21px;color:#FFFFFF;line-height:1.3;">
          ${safeSubject}
        </h1>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px;background-color:#FFFFFF;">
        ${paragraphs}
        ${ctaHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background-color:#F8FAFC;border-top:1px solid #E2E8F0;">
        <p style="margin:0;font-size:11px;color:#475569;line-height:1.5;">
          <strong style="color:#0F1D3A;">The Witnesses</strong> · The 5th Annual Computing Competition<br />
          Hosted by <strong>Newton International School West Bay</strong>, Doha, Qatar<br />
          Sender: ${GMAIL_SENDER_NAME} &lt;${GMAIL_SENDER_EMAIL}&gt;
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Dispatches an email directly through the user's connected Gmail account
 * with the display name "The Witnesses" <mind.format2@gmail.com>.
 */
export async function sendGmailAsTheWitnesses(
  payload: SendGmailPayload,
): Promise<{ id: string; threadId?: string }> {
  const fromEmail = sanitizeAddress(payload.senderEmail || GMAIL_SENDER_EMAIL);
  const toEmail = sanitizeAddress(payload.to);
  if (!toEmail || !toEmail.includes('@')) {
    throw new Error('A valid recipient email address is required.');
  }

  const boundary = `witnesses_alt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const html =
    payload.htmlBody ||
    buildBrandedHtmlEmail({
      subject: payload.subject,
      bodyText: payload.plainText,
    });

  const headers: string[] = [
    `From: "${GMAIL_SENDER_NAME}" <${fromEmail}>`,
    `To: ${toEmail}`,
  ];

  const cleanBcc = (payload.bcc ?? [])
    .map(sanitizeAddress)
    .filter((addr) => addr.includes('@'));
  if (cleanBcc.length > 0) {
    headers.push(`Bcc: ${cleanBcc.join(', ')}`);
  }

  if (payload.replyTo && payload.replyTo.includes('@')) {
    headers.push(`Reply-To: ${sanitizeAddress(payload.replyTo)}`);
  }

  headers.push(
    `Subject: ${encodeMimeHeader(payload.subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  );

  const mimeMessage = [
    ...headers,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    toBase64Utf8(payload.plainText),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    toBase64Utf8(html),
    '',
    `--${boundary}--`,
  ].join('\r\n');

  const raw = toBase64UrlUtf8(mimeMessage);

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${payload.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        'Gmail permission needs to be refreshed. Click "Reconnect Google (Drive & Gmail)" and approve sending emails from mind.format2@gmail.com.',
      );
    }
    throw new Error(`Gmail could not send the email (${res.status}): ${errText || res.statusText}`);
  }

  return (await res.json()) as { id: string; threadId?: string };
}
