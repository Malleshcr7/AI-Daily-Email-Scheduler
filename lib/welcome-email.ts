import { escapeHtml, wrapEmailHtml } from "@/lib/email-template";

export function buildWelcomeEmail(name: string, email: string) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const inner = `<p style="margin-top:0;">Hi ${escapeHtml(name)},</p>
<p>You have been added to <strong>AI Scheduler</strong> by an administrator.</p>
<p>As of now you can:</p>
<ul style="padding-left:20px;">
<li>Open <a href="${appUrl}/login">${escapeHtml(appUrl)}/login</a></li>
<li>Enter your email: <strong>${escapeHtml(email)}</strong></li>
<li>Request your daily schedule and receive it by email</li>
<li>Reply to schedule emails to update your plan</li>
</ul>
<p>No password is required — just use your email to sign in.</p>`;

  return wrapEmailHtml(inner, {
    title: "Welcome to AI Scheduler",
    footer: "Sent by AI Scheduler.",
  });
}
