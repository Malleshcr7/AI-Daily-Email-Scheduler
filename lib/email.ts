import nodemailer, { type Transporter } from "nodemailer";
import { getEmailFromAddress } from "@/lib/email-template";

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
  const mailOptions: nodemailer.SendMailOptions = {
    from: getEmailFromAddress(),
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
