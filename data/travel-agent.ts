/**
 * data/travel-agent.ts
 *
 * Real-world Travel Planning AI loop using the Gemini API.
 *
 * This script integrates with actual APIs:
 *  1. Google Gemini completions (via generativelanguage.googleapis.com) -> Cachable (Safe)
 *  2. Open-Meteo Weather API (via api.open-meteo.com) -> Cachable (Safe, no keys required)
 *  3. RestCountries Currency API (via restcountries.com) -> Cachable (Safe, no keys required)
 *  4. Stripe Payment Intent (via api.stripe.com) -> NEVER Cached (Unsafe)
 *  5. Twilio SMS Notify (via api.twilio.com) -> NEVER Cached (Unsafe)
 *
 * Keys:
 *  - Reads GEMINI_API_KEY from environment to call Gemini.
 *  - Reads STRIPE_SECRET_KEY and TWILIO_ACCOUNT_SID/AUTH_TOKEN to call Stripe/Twilio.
 *    If keys are missing, requests will still execute to the real servers, returning
 *    401/403 responses. Mock-Grid will capture these responses and route them according
 *    to safety classifications.
 *
 * Testing Semantic Cache:
 *  - When in replay mode, we change the user's prompt wording:
 *    From: "I want to plan a weekend trip to New York City, tell me things to see."
 *    To:   "Please help me plan a weekend trip to NYC and list places to visit."
 *  - Level 3 Semantic Similarity will match the vectors and return the Gemini response
 *    instantly from the cache!
 */

import "dotenv/config";
import { config } from "../shared/config";
import { createLogger } from "../shared/logger";

const logger = createLogger("travel-agent");
const isReplay = process.env.MOCKGRID_MODE === "replay";

async function run() {
  logger.info("Starting Travel Planning AI Agent...");

  // 1. Fetch Currency Data (RestCountries API - Real API, no keys required)
  logger.info("Agent Step 1: Querying local currency & country metrics...");
  const currencyRes = await fetch("https://restcountries.com/v3.1/name/united%20states?fields=currencies");
  const currencyData = await currencyRes.text();
  logger.info(`Agent Step 1 Completed (Status: ${currencyRes.status}, Size: ${currencyData.length} bytes)`);

  // 2. Fetch Weather Data (Open-Meteo API - Real API, no keys required)
  logger.info("Agent Step 2: Querying destination weather forecast...");
  const weatherRes = await fetch("https://api.open-meteo.com/v1/forecast?latitude=40.71&longitude=-74.00&current=temperature_2m");
  const weatherData = await weatherRes.text();
  logger.info(`Agent Step 2 Completed (Status: ${weatherRes.status}, Size: ${weatherData.length} bytes)`);

  // 3. Gemini Planner completions (generativelanguage.googleapis.com - Requires GEMINI_API_KEY)
  const geminiKey = process.env.GEMINI_API_KEY || "mock-placeholder-key";
  const userPrompt = isReplay
    ? "Please help me plan a weekend trip to NYC and list places to visit."
    : "I want to plan a weekend trip to New York City, tell me things to see.";

  logger.info(`Agent Step 3: Generating trip agenda via Google Gemini (Prompt: "${userPrompt}")...`);
  try {
    const geminiRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiKey}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        contents: [{
          parts: [{ text: userPrompt }]
        }]
      })
    });
    const geminiData = await geminiRes.json() as any;
    if (geminiRes.status === 200) {
      const content = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      logger.info(`Agent Step 3 Completed! Gemini Plan:\n"${content.slice(0, 150).replace(/\n/g, " ")}..."`);
    } else {
      logger.warn(`Agent Step 3 Completed with status ${geminiRes.status}: ${JSON.stringify(geminiData)}`);
    }
  } catch (err) {
    logger.error("Agent Step 3 Failed to contact Gemini", err);
  }

  // 4. Stripe Payment (api.stripe.com - Marked UNSAFE, must always call live)
  const stripeKey = process.env.STRIPE_SECRET_KEY || "sk_test_mock_holder";
  logger.info("Agent Step 4: Authorizing Stripe payment for trip bookings (Unsafe POST)...");
  try {
    const stripeRes = await fetch("https://api.stripe.com/v1/payment_intents", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${stripeKey}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        amount: "15000",
        currency: "usd",
        "payment_method_types[]": "card",
        description: "Travel Planning Service booking fee"
      }).toString()
    });
    const stripeData = await stripeRes.json() as any;
    logger.info(`Agent Step 4 Completed! Stripe Status: ${stripeRes.status}`);
    if (stripeRes.status !== 200) {
      logger.info(`(Stripe returned error info: ${stripeData?.error?.message || "unauthorized"})`);
    }
  } catch (err) {
    logger.error("Agent Step 4 Failed to call Stripe", err);
  }

  // 5. Twilio SMS Alert (api.twilio.com - Marked UNSAFE, must always call live)
  const twilioSid = process.env.TWILIO_ACCOUNT_SID || "ACmockholder";
  const twilioToken = process.env.TWILIO_AUTH_TOKEN || "mocktokenholder";
  logger.info("Agent Step 5: Dispatching Twilio SMS booking alert (Unsafe POST)...");
  try {
    const twilioRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
      method: "POST",
      headers: {
        "Authorization": `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        To: "+15551234567",
        From: "+15557654321",
        Body: "Your NYC travel plans have been confirmed!"
      }).toString()
    });
    logger.info(`Agent Step 5 Completed! Twilio Status: ${twilioRes.status}`);
  } catch (err) {
    logger.error("Agent Step 5 Failed to call Twilio", err);
  }

  logger.info("Travel Agent pipeline execution finished!");
}

run().catch((err) => {
  logger.error("Travel Agent script crashed:", err instanceof Error ? err.stack : String(err));
  process.exit(1);
});
