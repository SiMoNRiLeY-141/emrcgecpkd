import { getSupabaseAdmin, isSupabaseAdminConfigured } from "./supabaseAdmin";

// Resolve the caller's IP as reported by the platform proxy.
export function getClientIp(req) {
  const forwarded = req.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

// Consume one token from a server-side bucket. Returns true when the request
// is allowed. If the limiter is unreachable we fail open (log and allow) so a
// transient database error cannot block legitimate submissions.
export async function consumeRateLimit(
  bucket,
  subject,
  limit,
  windowSeconds,
) {
  if (!isSupabaseAdminConfigured) {
    return true;
  }
  try {
    const { data, error } = await getSupabaseAdmin().rpc("consume_rate_limit", {
      p_bucket: bucket,
      p_subject: subject,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) {
      console.error("Rate limit check failed:", error.message);
      return true;
    }
    return data === true;
  } catch (error) {
    console.error("Rate limit check threw:", error);
    return true;
  }
}
