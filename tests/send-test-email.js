// tests/send-test-email.js
/**
 * Manual Brevo SMTP / API delivery verification script.
 * Run with: node tests/send-test-email.js
 */
require("dotenv").config();
const { sendTransactionalEmail, buildOtpEmailHtml } = require("../backend/emailService");

async function testEmail() {
  const targetEmail = (process.env.EMAIL_USER || "kushshah.ce@gmail.com").trim();
  const credential = process.env.EMAIL_PASS ? process.env.EMAIL_PASS.trim() : "";

  console.log("[Email Diagnostic] Sender:", targetEmail);
  console.log("[Email Diagnostic] Transport mode:", credential.startsWith("xsmtpsib-") ? "Brevo SMTP" : "Brevo REST API");

  try {
    const html = buildOtpEmailHtml(
      "Diagnostic Verification",
      "Your Brevo email transport for Shreeji Complex Finance is configured properly.",
      "482910"
    );
    const res = await sendTransactionalEmail(targetEmail, "Shreeji Complex Finance — Mail Transport Check", html);
    console.log("[Email Diagnostic] Success:", res);
  } catch (err) {
    console.error("[Email Diagnostic] Failed:", err.message);
    process.exit(1);
  }
}

testEmail();
