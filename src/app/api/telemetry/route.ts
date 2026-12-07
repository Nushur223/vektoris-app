import { NextResponse } from "next/server";
import { getActiveKeyValues } from "@/lib/keyStore";
import { evaluateAndDispatchWebhooks } from "@/lib/webhookStore";

export type Provider = "OpenAI" | "Anthropic" | "Google";

export interface TelemetryPayload {
  provider: Provider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

export interface StoredLog extends TelemetryPayload {
  id: string;
  time: string;
  costUsd: number;
}

const PRICING_PER_1M: Record<string, { input: number; output: number }> = {
  "gpt-4o": { input: 2.5, output: 10.0 },
  "claude-3-5-sonnet": { input: 3.0, output: 15.0 },
  "gemini-2.5-flash": { input: 0.3, output: 2.5 },
};

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY || "";

const globalForLogs = globalThis as typeof globalThis & {
  __vektorisFallbackLogs?: StoredLog[];
};
const fallbackLogs = globalForLogs.__vektorisFallbackLogs ?? [];
globalForLogs.__vektorisFallbackLogs = fallbackLogs;

function supabaseHeaders() {
  return {
    "Content-Type": "application/json",
    apikey: SUPABASE_SECRET_KEY,
  };
}

export async function GET() {
  if (SUPABASE_URL && SUPABASE_SECRET_KEY) {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/telemetry_logs?select=*&order=created_at.asc`,
        {
          headers: supabaseHeaders(),
          cache: "no-store",
        }
      );

      if (res.ok) {
        const rows = (await res.json()) as Array<{
          id: string;
          time_label: string;
          provider: Provider;
          model: string;
          input_tokens: number;
          output_tokens: number;
          latency_ms: number;
          cost_usd: number;
        }>;

        const logs: StoredLog[] = rows.map((r) => ({
          id: r.id,
          time: r.time_label,
          provider: r.provider,
          model: r.model,
          inputTokens: r.input_tokens,
          outputTokens: r.output_tokens,
          latencyMs: r.latency_ms,
          costUsd: r.cost_usd,
        }));

        return NextResponse.json({ logs });
      }
    } catch {
      // Fall back to local logs when Supabase DNS/network is unreachable
    }
  }

  return NextResponse.json({ logs: fallbackLogs });
}

export async function POST(req: Request) {
  const authHeader = req.headers.get("x-vektoris-key") || "";
  const activeKeys = getActiveKeyValues();
  if (!authHeader || !activeKeys.has(authHeader)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Invalid or revoked x-vektoris-key header" },
      { status: 401 }
    );
  }

  let body: Partial<TelemetryPayload>;
  try {
    body = (await req.json()) as Partial<TelemetryPayload>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  const model = String(body.model || "gpt-4o");
  const provider: Provider =
    body.provider === "Anthropic" || body.provider === "Google"
      ? body.provider
      : "OpenAI";
  const inputTokens = Math.max(0, Number(body.inputTokens) || 0);
  const outputTokens = Math.max(0, Number(body.outputTokens) || 0);
  const latencyMs = Math.max(1, Math.round(Number(body.latencyMs) || 400));

  const rates = PRICING_PER_1M[model] ?? { input: 2.0, output: 8.0 };
  const costUsd =
    (inputTokens / 1_000_000) * rates.input +
    (outputTokens / 1_000_000) * rates.output;

  const id = String(Date.now());
  const timeLabel = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  const entry: StoredLog = {
    id,
    time: timeLabel,
    provider,
    model,
    inputTokens,
    outputTokens,
    latencyMs,
    costUsd,
  };

  fallbackLogs.push(entry);
  const cumulativeSpendUsd = fallbackLogs.reduce((acc, item) => acc + item.costUsd, 0);

  await evaluateAndDispatchWebhooks({
    provider,
    model,
    latencyMs,
    costUsd,
    cumulativeSpendUsd,
  });

  if (SUPABASE_URL && SUPABASE_SECRET_KEY) {
    try {
      const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/telemetry_logs`, {
        method: "POST",
        headers: {
          ...supabaseHeaders(),
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          id,
          time_label: timeLabel,
          provider,
          model,
          input_tokens: inputTokens,
          output_tokens: outputTokens,
          latency_ms: latencyMs,
          cost_usd: costUsd,
        }),
      });

      if (insertRes.ok) {
        return NextResponse.json({ ok: true, entry }, { status: 201 });
      }
    } catch {
      // Fall back to local logs when Supabase DNS/network is unreachable
    }
  }

  return NextResponse.json({ ok: true, entry, storage: "local-fallback" }, { status: 201 });
}