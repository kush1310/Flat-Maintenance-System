// backend/emailService.js
/**
 * Transactional email dispatcher supporting Brevo SMTP relay (xsmtpsib-...)
 * via Nodemailer and Brevo v3 HTTP API (xkeysib-...) via fetch.
 *
 * Security controls (EHEv1-eBook Module 07 & Module 09):
 *   - All dynamic text interpolated into HTML templates is strictly HTML-escaped.
 *   - Enforces TLS >= 1.2 for SMTP transport.
 *   - Never logs API keys, SMTP passwords, or raw OTP codes.
 */

const nodemailer = require("nodemailer");
const fetch = global.fetch || require("node-fetch");
const { escapeHtml } = require("./security");

let cachedTransporter = null;

/**
 * resolveSenderConfig
 *
 * Resolves verified sender email and display name from environment variables.
 *
 * @returns {{ email: string, name: string }} Verified sender details.
 */
function resolveSenderConfig() {
  const email = (process.env.EMAIL_USER || "kushshah.ce@gmail.com").trim();
  const name = (process.env.EMAIL_FROM_NAME || "Kush | Shreeji Complex").trim();
  return { email, name };
}

/**
 * getSmtpTransporter
 *
 * Lazily initializes and caches the Nodemailer transporter for Brevo SMTP relay.
 *
 * @param  {string} smtpPass - Brevo SMTP key (xsmtpsib-...).
 * @param  {string} smtpUser - Brevo SMTP login identity.
 * @returns {import('nodemailer').Transporter} Configured SMTP transporter.
 */
function getSmtpTransporter(smtpPass, smtpUser) {
  if (cachedTransporter) return cachedTransporter;

  cachedTransporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp-relay.brevo.com",
    port: Number(process.env.SMTP_PORT || 587),
    secure: false,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
    tls: {
      minVersion: "TLSv1.2",
      rejectUnauthorized: true,
    },
  });

  return cachedTransporter;
}

/**
 * sendTransactionalEmail
 *
 * Sends a transactional HTML email using Brevo SMTP relay or Brevo v3 REST API,
 * selecting the transport automatically from the configured credential prefix.
 *
 * @param  {string} toEmail     - Destination email address.
 * @param  {string} subject     - Plaintext email subject.
 * @param  {string} htmlContent - Pre-sanitized HTML email body.
 * @returns {Promise<{ delivered: boolean, transport: string }>} Delivery metadata.
 * @throws {Error} When credentials are missing or remote mail relay rejects delivery.
 */
async function sendTransactionalEmail(toEmail, subject, htmlContent) {
  const apiKey = process.env.BREVO_API_KEY ? process.env.BREVO_API_KEY.trim() : "";
  const emailPass = process.env.EMAIL_PASS ? process.env.EMAIL_PASS.trim() : "";
  const credential = apiKey || emailPass;
  const { email: senderEmail, name: senderName } = resolveSenderConfig();

  if (!credential) {
    throw new Error("Missing BREVO_API_KEY or EMAIL_PASS credential in server environment.");
  }

  if (credential.startsWith("xsmtpsib-") && !apiKey) {
    const smtpUser = (process.env.SMTP_USER || senderEmail).trim();
    const transporter = getSmtpTransporter(credential, smtpUser);
    await transporter.sendMail({
      from: `"${senderName}" <${senderEmail}>`,
      to: toEmail,
      replyTo: senderEmail,
      subject,
      html: htmlContent,
    });
    return { delivered: true, transport: "brevo-smtp" };
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "api-key": apiKey || credential,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      replyTo: { name: senderName, email: senderEmail },
      to: [{ email: toEmail }],
      subject,
      htmlContent,
    }),
  });

  if (!response.ok) {
    const status = response.status;
    throw new Error(`Brevo API error (${status}).`);
  }

  return { delivered: true, transport: "brevo-api" };
}

/**
 * buildOtpEmailHtml
 *
 * Builds an escaped HTML email for login, registration, recovery, or settings OTPs.
 *
 * @param  {string} heading     - Email banner title.
 * @param  {string} description - Purpose text shown above the OTP.
 * @param  {string} otpCode     - 6-digit numeric OTP code.
 * @param  {string} accentHex   - Brand accent color hex.
 * @returns {string} Sanitized HTML template string.
 */
function buildOtpEmailHtml(heading, description, otpCode, accentHex = "#0891b2") {
  const safeHeading = escapeHtml(heading);
  const safeDescription = escapeHtml(description);
  const safeOtp = escapeHtml(otpCode);
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(accentHex) ? accentHex : "#0891b2";

  return `
    <div style="font-family: Inter, Arial, sans-serif; padding: 24px; background: #f1f5f9; color: #0f172a;">
      <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #0891b2, #0d9488); padding: 20px 24px; color: #ffffff;">
          <h2 style="margin: 0; font-size: 20px;">Shreeji Complex Finance</h2>
          <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.9;">${safeHeading}</p>
        </div>
        <div style="padding: 24px;">
          <p style="margin: 0 0 16px; font-size: 14px; color: #334155;">${safeDescription}</p>
          <div style="background: #f8fafc; border: 1px dashed ${safeColor}; border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 16px;">
            <span style="font-family: monospace; font-size: 30px; font-weight: 700; letter-spacing: 6px; color: ${safeColor};">${safeOtp}</span>
          </div>
          <p style="margin: 0; font-size: 12px; color: #64748b;">This verification code expires in 5 minutes. Never share this code with anyone.</p>
        </div>
      </div>
    </div>
  `;
}

/**
 * buildReceiptEmailHtml
 *
 * Builds an escaped HTML maintenance payment receipt email.
 *
 * @param  {Object} params - Verified receipt data fields.
 * @returns {string} Sanitized HTML receipt template.
 */
function buildReceiptEmailHtml({ flatNumber, date, months, year, amount, mode, remarks, utrNumber }) {
  const safeFlat = escapeHtml(flatNumber);
  const safeDate = escapeHtml(date);
  const safeYear = escapeHtml(String(year));
  const safeMonths = escapeHtml(Array.isArray(months) ? months.join(", ") : String(months));
  const safeAmount = Number(amount).toFixed(2);
  const safeMode = escapeHtml(mode);
  const safeRemarks = escapeHtml(remarks || "N/A");
  const safeUtr = utrNumber ? escapeHtml(utrNumber) : "";

  return `
    <div style="font-family: Inter, Arial, sans-serif; padding: 24px; background: #f1f5f9; color: #0f172a;">
      <div style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #0891b2, #0d9488); padding: 20px 24px; color: #ffffff;">
          <h2 style="margin: 0; font-size: 20px;">Maintenance Payment Receipt - Flat ${safeFlat}</h2>
          <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.9;">Shreeji Complex Members Flat Association</p>
        </div>
        <div style="padding: 24px;">
          <p style="margin: 0 0 16px; font-size: 14px; color: #334155;">Dear Resident, your maintenance payment has been verified and recorded.</p>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <tr><td style="padding: 8px 0; color: #64748b;">Flat Number</td><td style="padding: 8px 0; text-align: right; font-weight: 600;">Flat ${safeFlat}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Payment Date</td><td style="padding: 8px 0; text-align: right; font-weight: 600;">${safeDate}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Period (${safeYear})</td><td style="padding: 8px 0; text-align: right; font-weight: 600;">${safeMonths}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748b;">Payment Mode</td><td style="padding: 8px 0; text-align: right; font-weight: 600;">${safeMode}</td></tr>
            ${safeUtr ? `<tr><td style="padding: 8px 0; color: #64748b;">UTR / Reference</td><td style="padding: 8px 0; text-align: right; font-family: monospace;">${safeUtr}</td></tr>` : ""}
            <tr><td style="padding: 8px 0; color: #64748b;">Remarks</td><td style="padding: 8px 0; text-align: right;">${safeRemarks}</td></tr>
            <tr style="border-top: 1px solid #e2e8f0;"><td style="padding: 12px 0; font-weight: 700;">Total Paid</td><td style="padding: 12px 0; text-align: right; color: #059669; font-size: 18px; font-weight: 700;">Rs. ${safeAmount}</td></tr>
          </table>
          <p style="margin: 16px 0 0; font-size: 12px; color: #64748b;">Automated receipt generated by Shreeji Complex Finance. Contact: +91 9426557314</p>
        </div>
      </div>
    </div>
  `;
}

module.exports = {
  sendTransactionalEmail,
  buildOtpEmailHtml,
  buildReceiptEmailHtml,
};
