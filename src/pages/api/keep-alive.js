// pages/api/keep-alive.js
import supabase from "../../lib/supabase";
import { withTimeout } from "../../lib/supabaseQuery";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  const method = req.method || "GET";
  if (method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).json({ message: "Method Not Allowed" });
  }

  try {
    const { data, error } = await withTimeout(
      supabase.from("news").select("id").limit(1),
    );
    if (error) throw error;
    res.status(200).json({ message: "Supabase pinged successfully", data });
  } catch (error) {
    console.error("Error pinging Supabase:", error);
    res.status(500).json({ message: "Error pinging Supabase" });
  }
}
