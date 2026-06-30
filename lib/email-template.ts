const APP_NAME = process.env.EMAIL_FROM_NAME ?? "AI Scheduler";

export function getEmailFromAddress(): string {
  const address = process.env.EMAIL_FROM ?? process.env.SMTP_USER;
  if (!address) {
    throw new Error("EMAIL_FROM or SMTP_USER must be configured");
  }
  return `"${APP_NAME}" <${address}>`;
}

export function wrapEmailHtml(
  content: string,
  options?: { title?: string; footer?: string }
): string {
  const title = options?.title ?? APP_NAME;
  const footer =
    options?.footer ??
    "Reply to this email to update your schedule. Sent by AI Scheduler.";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b;line-height:1.6;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f4f5;padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #e4e4e7;overflow:hidden;">
<tr><td style="background:#18181b;padding:20px 28px;">
<div style="font-size:18px;font-weight:600;color:#ffffff;letter-spacing:0.02em;">${escapeHtml(APP_NAME)}</div>
<div style="font-size:12px;color:#a1a1aa;margin-top:4px;">Your personal schedule assistant</div>
</td></tr>
<tr><td style="padding:28px;font-size:15px;">
${content}
</td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid #f4f4f5;font-size:12px;color:#71717a;">
${escapeHtml(footer)}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
