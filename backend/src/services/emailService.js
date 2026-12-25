/**
 * Sends a real sign-in approval email to the user's phone inbox when RESEND_API_KEY is configured.
 * Uses native fetch() — zero extra SMTP dependencies needed.
 * NEVER fabricates email delivery when credentials are absent.
 */
export async function sendLoginApprovalEmail({ to, username, matchCode, approvalUrl, ipAddress, userAgent }) {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const from = (process.env.EMAIL_FROM || 'Krikbuzz Live <onboarding@resend.dev>').trim();

  if (!apiKey) {
    return {
      sent: false,
      channel: 'direct-link',
      reason: 'RESEND_API_KEY not configured — use the QR code or direct approval link for cross-device testing.',
    };
  }

  const html = `
    <div style="font-family:Inter,system-ui,sans-serif;background:#040812;color:#f1f5f9;padding:32px;border-radius:16px;max-width:520px;margin:0 auto;border:1px solid rgba(52,211,153,0.35);">
      <h2 style="margin:0 0 8px;color:#34d399;">Krikbuzz Live — Confirm Sign-In</h2>
      <p style="margin:0 0 18px;color:#cbd5e1;font-size:14px;">
        Hi <strong>${escapeHtml(username)}</strong>, was this you trying to sign in?
      </p>
      <div style="background:#071326;border:1px solid rgba(255,255,255,0.12);border-radius:12px;padding:16px;margin-bottom:20px;">
        <div style="font-size:11px;letter-spacing:0.15em;text-transform:uppercase;color:#94a3b8;">Security Match Code</div>
        <div style="font-size:36px;font-weight:800;letter-spacing:0.2em;color:#67e8f9;font-family:monospace;">${escapeHtml(matchCode)}</div>
        <div style="font-size:12px;color:#94a3b8;margin-top:8px;">
          Device: ${escapeHtml(userAgent.slice(0, 90))}<br/>
          IP: ${escapeHtml(ipAddress)}
        </div>
      </div>
      <a href="${escapeAttr(approvalUrl)}" style="display:inline-block;background:#10b981;color:#040812;font-weight:800;text-decoration:none;padding:14px 24px;border-radius:10px;font-size:14px;letter-spacing:0.06em;">
        YES, IT'S ME — APPROVE SIGN-IN
      </a>
      <p style="margin:18px 0 0;font-size:12px;color:#64748b;">
        This request expires in 3 minutes. If you did not try to sign in, open the link to deny it or ignore this email.
      </p>
    </div>
  `;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `Krikbuzz Live Sign-In Request — Code ${matchCode}`,
        html,
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { sent: false, channel: 'direct-link', reason: `Email provider rejected request (${res.status}): ${txt.slice(0, 120)}` };
    }
    return { sent: true, channel: 'resend', reason: '' };
  } catch (err) {
    return { sent: false, channel: 'direct-link', reason: err?.message || 'Email request failed' };
  }
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(s) {
  return escapeHtml(s).replace(/'/g, '&#39;');
}
