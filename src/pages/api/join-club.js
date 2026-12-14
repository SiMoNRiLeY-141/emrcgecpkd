// src/pages/api/join-club.js
import { getSupabaseAdmin } from "../../lib/supabaseAdmin";
import { consumeRateLimit, getClientIp } from "../../lib/serverRateLimit";

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
const BATCH_RE = /^[0-9]{4}-[0-9]{4}$/;
const DEPARTMENTS = new Set(["CE", "CSE", "ECE", "EEE", "IT", "ME"]);

// Per-IP throttle: 12 enrollments/lookups per 5 minutes.
const RATE_LIMIT = { limit: 12, windowSeconds: 300 };

function readString(value) {
  return typeof value === "string" ? value.trim() : "";
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};

  const name = readString(body.name);
  const email = readString(body.email).toLowerCase();
  const department = readString(body.department).toUpperCase();
  const batch = readString(body.batch);

  if (name.length < 2 || name.length > 120) {
    return res.status(400).json({ error: "Enter your full name." });
  }
  if (email.length > 254 || !EMAIL_RE.test(email)) {
    return res.status(400).json({ error: "Enter a valid college email." });
  }
  if (!DEPARTMENTS.has(department)) {
    return res.status(400).json({ error: "Select a valid department." });
  }
  if (!BATCH_RE.test(batch)) {
    return res
      .status(400)
      .json({ error: "Enter your batch in the format 2023-2027." });
  }

  const allowed = await consumeRateLimit(
    "join_club",
    getClientIp(req),
    RATE_LIMIT.limit,
    RATE_LIMIT.windowSeconds,
  );
  if (!allowed) {
    return res
      .status(429)
      .json({ error: "Too many attempts. Please try again in a few minutes." });
  }

  try {
    const { data, error } = await getSupabaseAdmin().rpc("join_club", {
      p_name: name,
      p_email: email,
      p_department: department,
      p_batch: batch,
    });

    if (error) {
      const message = error.message || "";
      if (message.includes("member_details_mismatch")) {
        // Do not reveal whether the email is registered.
        return res.status(403).json({
          error:
            "The name does not match the details registered for this email.",
        });
      }
      if (
        message.includes("invalid_name") ||
        message.includes("invalid_email") ||
        message.includes("invalid_department") ||
        message.includes("invalid_batch")
      ) {
        return res
          .status(400)
          .json({ error: "Please check the details you entered." });
      }
      console.error("join_club failed:", error);
      return res
        .status(500)
        .json({ error: "Enrollment failed. Please try again later." });
    }

    return res.status(200).json({
      member_id: data.member_id,
      name: data.name,
      email: data.email,
      department: data.department,
      batch: data.batch,
      created: data.created === true,
    });
  } catch (error) {
    console.error("join_club threw:", error);
    return res
      .status(500)
      .json({ error: "Enrollment failed. Please try again later." });
  }
}
