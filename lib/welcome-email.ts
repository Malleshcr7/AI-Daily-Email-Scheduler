export function buildWelcomeEmail(name: string, email: string) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return `<html><body style="font-family:sans-serif;line-height:1.6;color:#111">
<h2>Welcome to AI Scheduler</h2>
<p>Hi ${name},</p>
<p>You have been added to <strong>AI Scheduler</strong> by an administrator.</p>
<p>As of now you can:</p>
<ul>
<li>Open <a href="${appUrl}/login">${appUrl}/login</a></li>
<li>Enter your email: <strong>${email}</strong></li>
<li>Request your daily schedule and receive it by email</li>
<li>Reply to schedule emails to update your plan</li>
</ul>
<p>No password is required — just use your email to sign in.</p>
<p>— AI Scheduler</p>
</body></html>`;
}
