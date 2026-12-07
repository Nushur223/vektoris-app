export function getTypeScriptSdk(origin: string, apiKey: string): string {
  return `// vektoris.ts — Drop-in Enterprise AI Telemetry Wrapper
export async function trackVektorisCall<T>(params: {
  provider: "OpenAI" | "Anthropic" | "Google";
  model: string;
  inputTokens: number;
  outputTokens: number;
  execute: () => Promise<T>;
}): Promise<T> {
  const start = performance.now();
  const result = await params.execute();
  const latencyMs = Math.max(1, Math.round(performance.now() - start));

  fetch("${origin}/api/telemetry", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-vektoris-key": "${apiKey}",
    },
    body: JSON.stringify({
      provider: params.provider,
      model: params.model,
      inputTokens: params.inputTokens,
      outputTokens: params.outputTokens,
      latencyMs,
    }),
  }).catch(() => {});

  return result;
}`;
}

export function getPythonSdk(origin: string, apiKey: string): string {
  return `# vektoris.py — Drop-in Python AI & Data Pipeline Telemetry Client
import time
import requests

VEKTORIS_ENDPOINT = "${origin}/api/telemetry"
VEKTORIS_KEY = "${apiKey}"

def log_vektoris_event(provider: str, model: str, input_tokens: int, output_tokens: int, latency_ms: int):
    requests.post(
        VEKTORIS_ENDPOINT,
        headers={
            "Content-Type": "application/json",
            "x-vektoris-key": VEKTORIS_KEY,
        },
        json={
            "provider": provider,
            "model": model,
            "inputTokens": input_tokens,
            "outputTokens": output_tokens,
            "latencyMs": latency_ms,
        },
        timeout=3,
    )`;
}