import { NextResponse } from "next/server";

export async function GET() {
  const rawKey = process.env.GEMINI_API_KEY ?? "";
  const cleanedKey = rawKey.replace(/[\r\n]+/g, "").trim().replace(/^["']|["']$/g, "").trim();
  const aiConfigured = Boolean(cleanedKey);
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  return NextResponse.json({
    ok: true,
    aiConfigured,
    mode: aiConfigured ? "gemini" : "local",
    model: aiConfigured ? model : null,
  });
}
