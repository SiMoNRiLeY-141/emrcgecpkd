// src/pages/api/maintenance.js
import { getSupabaseAdmin } from "../../lib/supabaseAdmin";
import { consumeRateLimit, getClientIp } from "../../lib/serverRateLimit";

const FIELD_LIMITS = {
  name: 120,
  department: 120,
  location: 200,
  issue: 2000,
};

// Per-IP throttle: 5 maintenance reports per 10 minutes.
const RATE_LIMIT = { limit: 5, windowSeconds: 600 };
const MAX_BODY_BYTES = 16 * 1024;

function readString(value) {
  return typeof value === "string" ? value.trim() : "";
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: "Method not allowed" });
  }

  const contentLength = Number(req.headers?.["content-length"] || 0);
  if (contentLength > MAX_BODY_BYTES) {
    return res.status(413).json({ error: "Request body is too large." });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};

  // Honeypot: bots fill hidden fields that humans never see.
  if (readString(body.company)) {
    return res.status(200).json({ message: "Request received." });
  }

  const name = readString(body.name);
  const department = readString(body.department);
  const location = readString(body.location);
  const issue = readString(body.issue);

  if (!name || name.length > FIELD_LIMITS.name) {
    return res.status(400).json({ error: "Enter your name or designation." });
  }
  if (!department || department.length > FIELD_LIMITS.department) {
    return res.status(400).json({ error: "Enter your department." });
  }
  if (!location || location.length > FIELD_LIMITS.location) {
    return res.status(400).json({ error: "Enter the issue location." });
  }
  if (!issue || issue.length > FIELD_LIMITS.issue) {
    return res
      .status(400)
      .json({ error: "Describe the issue (up to 2000 characters)." });
  }

  const allowed = await consumeRateLimit(
    "maintenance",
    getClientIp(req),
    RATE_LIMIT.limit,
    RATE_LIMIT.windowSeconds,
  );
  if (!allowed) {
    return res
      .status(429)
      .json({ error: "Too many requests. Please try again later." });
  }

  try {
    const { error } = await getSupabaseAdmin()
      .from("maintenance_requests")
      .insert([{ name, department, location, issue }]);

    if (error) {
      console.error("maintenance insert failed:", error);
      return res
        .status(500)
        .json({ error: "Could not submit your request. Please try again." });
    }

    return res.status(200).json({ message: "Request received." });
  } catch (error) {
    console.error("maintenance insert threw:", error);
    return res
      .status(500)
      .json({ error: "Could not submit your request. Please try again." });
  }
}
