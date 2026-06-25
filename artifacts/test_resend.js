const { Resend } = require('resend');
require('dotenv').config({ path: '.env.local' });

async function main() {
  const resend = new Resend(process.env.RESEND_API_KEY);
  console.log("Using API key:", process.env.RESEND_API_KEY);
  
  console.log("Sending email from hello@asikko.com to hello@asikko.com...");
  try {
    const result = await resend.emails.send({
      from: "ASIKKO <hello@asikko.com>",
      to: "hello@asikko.com",
      subject: "Test hello@asikko.com",
      html: "<p>Hello World</p>",
    });
    console.log("Result (from asikko.com):", JSON.stringify(result, null, 2));
  } catch (err) {
    console.error("Error (from asikko.com):", err);
  }

  console.log("Sending email from onboarding@resend.dev to hello@asikko.com...");
  try {
    const result = await resend.emails.send({
      from: "ASIKKO <onboarding@resend.dev>",
      to: "hello@asikko.com",
      subject: "Test onboarding@resend.dev",
      html: "<p>Hello World</p>",
    });
    console.log("Result (from onboarding.dev):", JSON.stringify(result, null, 2));
  } catch (err) {
    console.error("Error (from onboarding.dev):", err);
  }
}

main();
