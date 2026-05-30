import nodemailer, { type Transporter } from "nodemailer";

let transporter: Transporter | null = null;

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = Number(process.env.SMTP_PORT ?? "587");

  if (!host || !user || !pass) {
    throw new Error("SMTP_HOST, SMTP_USER, and SMTP_PASS must be configured");
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });
  }

  return transporter;
}

export async function sendEmail(
  to: string,
  subject: string,
  html: string,
  inReplyTo?: string,
  references?: string
): Promise<string> {
  const from = process.env.EMAIL_FROM ?? process.env.SMTP_USER;
  if (!from) {
    throw new Error("EMAIL_FROM or SMTP_USER must be configured");
  }

  const mailOptions: nodemailer.SendMailOptions = {
    from,
    to,
    subject,
    html,
  };

  if (inReplyTo) {
    mailOptions.headers = {
      "In-Reply-To": inReplyTo,
      References: references ?? inReplyTo,
    };
  }

  const info = await getTransporter().sendMail(mailOptions);
  if (!info.messageId) {
    throw new Error("Email sent but no messageId returned");
  }
  return info.messageId;
}
