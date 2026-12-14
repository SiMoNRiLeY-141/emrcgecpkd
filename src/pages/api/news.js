// src/pages/api/news.js
import { NEWS_CARD_SELECT } from "../../lib/supabaseContent";
import supabase from "../../lib/supabase";
import { withTimeout } from "../../lib/supabaseQuery";

export default async function handler(req, res) {
  res.setHeader(
    "Cache-Control",
    "public, s-maxage=300, stale-while-revalidate=60",
  );

  const method = req.method || "GET";
  if (method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const newsQuery = supabase.from("news").select(NEWS_CARD_SELECT);
    const orderedNewsQuery =
      typeof newsQuery.order === "function"
        ? newsQuery.order("created_at", { ascending: false })
        : newsQuery;

    const { data, error } = await withTimeout(orderedNewsQuery);
    if (error) {
      throw error;
    }
    res.status(200).json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
