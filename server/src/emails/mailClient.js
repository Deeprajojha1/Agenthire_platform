import nodemailer from "nodemailer";
import { env } from "../config/env.js";

function hasSmtpConfiguration() {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.SMTP_FROM);
}

function createTransport() {
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS
    }
  });
}

export async function sendEmail(message) {
  if (!hasSmtpConfiguration()) {
    console.warn(JSON.stringify({
      service: "smtp",
      status: "simulated",
      to: message.to,
      subject: message.subject,
      reason: "SMTP credentials are not configured",
      timestamp: new Date().toISOString()
    }));
    return { sent: false, provider: "smtp", simulated: true, to: message.to, subject: message.subject };
  }

  try {
    const response = await createTransport().sendMail({
      from: env.SMTP_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html
    });
    console.log(JSON.stringify({
      service: "smtp",
      status: "sent",
      id: response.messageId,
      to: message.to,
      from: env.SMTP_FROM,
      subject: message.subject,
      timestamp: new Date().toISOString()
    }));
    return { sent: true, provider: "smtp", id: response.messageId, from: env.SMTP_FROM, to: message.to };
  } catch (cause) {
    console.error(JSON.stringify({
      service: "smtp",
      status: "failed",
      to: message.to,
      from: env.SMTP_FROM,
      subject: message.subject,
      error: { message: cause.message, code: cause.code },
      timestamp: new Date().toISOString()
    }));
    const error = new Error(cause.message || "SMTP email delivery failed");
    error.statusCode = 502;
    error.provider = "smtp";
    throw error;
  }
}
