/**
 * data/demo-agent.ts
 *
 * A multi-agent simulation loop to verify Mock-Grid's record/replay capabilities.
 *
 * This script simulates 5 agent steps calling 5 external services (represented
 * by mock URLs on httpbin.org to allow offline execution without API keys):
 *  1. Stripe charge creation (payment processing agent)
 *  2. OpenAI completions (LLM reasoning agent)
 *  3. Anthropic completions (LLM processing agent)
 *  4. Twilio SMS sending (notification agent)
 *  5. SendGrid email sending (dispatch agent)
 *
 * Special test case for Structural Similarity:
 *  - When in replay mode, the OpenAI request body is slightly altered
 *    (simulating non-deterministic LLM output variations).
 *  - The matching engine should recognize this, miss the exact match, and
 *    successfully fall back to the structural similarity match!
 */

import { config } from "../shared/config";
import { createLogger } from "../shared/logger";

const logger = createLogger("demo-agent");

// Detect if we are in replay mode by looking at the config
const isReplay = process.env.MOCKGRID_MODE === "replay";

async function runDemo() {
  logger.info("Starting demo agent loop...");

  // 1. Stripe Payment Step
  logger.info("Agent 1: Initiating Stripe charge...");
  const stripeRes = await fetch("https://httpbin.org/post?service=stripe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: 2000,
      currency: "usd",
      source: "tok_visa",
      description: "Charge for agent session",
    }),
  });
  logger.info(`Agent 1: Stripe response: ${stripeRes.status}`);

  // 2. OpenAI Reasoning Step (with non-deterministic body variation for replay)
  logger.info("Agent 2: Querying OpenAI...");
  const openAiBody = isReplay
    ? {
        model: "gpt-4",
        messages: [
          { role: "system", content: "You are a helpful assistant." },
          { role: "user", content: "Tell me a joke about robots." } // slightly altered for replay
        ],
        temperature: 0.7,
      }
    : {
        model: "gpt-4",
        messages: [
          { role: "system", content: "You are a helpful assistant." },
          { role: "user", content: "Tell me a joke about robot companions." }
        ],
        temperature: 0.7,
      };

  const openAiRes = await fetch("https://httpbin.org/post?service=openai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(openAiBody),
  });
  logger.info(`Agent 2: OpenAI response: ${openAiRes.status}`);

  // 3. Anthropic Analysis Step
  logger.info("Agent 3: Querying Anthropic...");
  const anthropicRes = await fetch("https://httpbin.org/post?service=anthropic", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-3-opus",
      messages: [{ role: "user", content: "Summarize the Stripe payload." }],
      max_tokens: 100,
    }),
  });
  logger.info(`Agent 3: Anthropic response: ${anthropicRes.status}`);

  // 4. Twilio SMS Notification
  logger.info("Agent 4: Dispatching Twilio SMS...");
  const twilioRes = await fetch("https://httpbin.org/post?service=twilio", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      to: "+15551234567",
      from: "+15557654321",
      body: "Agent task completed successfully.",
    }),
  });
  logger.info(`Agent 4: Twilio response: ${twilioRes.status}`);

  // 5. SendGrid Email Dispatch
  logger.info("Agent 5: Sending confirmation email via SendGrid...");
  const sendgridRes = await fetch("https://httpbin.org/post?service=sendgrid", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: "user@example.com" }] }],
      from: { email: "agents@mockgrid.dev" },
      subject: "Mock-Grid session report",
      content: [{ type: "text/plain", value: "All 5 agents ran successfully." }],
    }),
  });
  logger.info(`Agent 5: SendGrid response: ${sendgridRes.status}`);

  logger.info("Demo agent loop finished!");
}

// Execute the run
runDemo().catch((err) => {
  logger.error("Demo run failed:", err);
  process.exit(1);
});
