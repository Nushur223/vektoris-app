import { NextResponse } from "next/server";
import { getStore, isSupabaseConfigured } from "@/lib/vektorisStore";

export async function GET() {
  const supabaseEnabled = isSupabaseConfigured();
  const store = await getStore();
  return NextResponse.json({
    ok: true,
    persistence: supabaseEnabled ? "supabase-postgres" : "local-filesystem",
    embeddingProvider: process.env.OPENAI_API_KEY
      ? "openai-text-embedding-3-small"
      : process.env.GEMINI_API_KEY
      ? "gemini-text-embedding-004"
      : "deterministic-128d-cosine",
    counts: {
      logs: store.logs.length,
      vectors: store.vectors.length,
      streamEvents: store.streamEvents.length,
      apiKeys: store.apiKeys.length,
      webhookRules: store.webhookRules.length,
    },
  });
}
