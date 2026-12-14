// src/pages/api/subscribe.js
import { getSupabaseAdmin } from "../../lib/supabaseAdmin";
import { consumeRateLimit, getClientIp } from "../../lib/serverRateLimit";

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

// Per-IP throttle: 5 signups per 10 minutes.
const RATE_LIMIT = { limit: 5, windowSeconds: 600 };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }

  const email =
    typeof req.body?.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";

  if (email.length > 254 || !EMAIL_RE.test(email)) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }

  const allowed = await consumeRateLimit(
    "newsletter",
    getClientIp(req),
    RATE_LIMIT.limit,
    RATE_LIMIT.windowSeconds,
  );
  if (!allowed) {
    return res
      .status(429)
      .json({ error: "Too many attempts. Please try again later." });
  }

  try {
    const { error } = await getSupabaseAdmin()
      .from("newsletter_subscribers")
      .insert([{ email }]);

    if (error && error.code !== "23505") {
      throw error;
    }

    return res.status(200).json({
      message: "Thanks! Your subscription is confirmed.",
    });
  } catch (error) {
    console.error("Error subscribing:", error);
    return res
      .status(500)
      .json({ error: "Subscription failed. Please try again later." });
  }
}
