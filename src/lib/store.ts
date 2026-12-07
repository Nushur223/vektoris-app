export type Provider = "OpenAI" | "Anthropic" | "Google";

export interface ApiLog {
  id: string;
  time: string;
  provider: Provider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  costUsd: number;
}

export interface OrgApiKey {
  id: string;
  label: string;
  department: string;
  key: string;
  createdAt: string;
  active: boolean;
}

export interface WebhookRule {
  id: string;
  name: string;
  targetUrl: string;
  triggerType: "spend_cap" | "latency_sla" | "any_anomaly";
  thresholdValue: number;
  active: boolean;
}

export interface WebhookEventLog {
  id: string;
  time: string;
  ruleName: string;
  triggerType: string;
  summary: string;
  deliveryStatus: "dispatched" | "simulated" | "failed";
}

const MODEL_PRICING: Record<string, { inputPer1M: number; outputPer1M: number }> = {
  "gpt-4o": { inputPer1M: 2.5, outputPer1M: 10.0 },
  "claude-3-5-sonnet": { inputPer1M: 3.0, outputPer1M: 15.0 },
  "gemini-2.5-flash": { inputPer1M: 0.15, outputPer1M: 0.6 },
};

export function calculateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number
): number {
  const pricing = MODEL_PRICING[model] ?? { inputPer1M: 2.0, outputPer1M: 8.0 };
  const inputCost = (Math.max(0, inputTokens) / 1_000_000) * pricing.inputPer1M;
  const outputCost = (Math.max(0, outputTokens) / 1_000_000) * pricing.outputPer1M;
  return Number((inputCost + outputCost).toFixed(6));
}

const globalForVektoris = globalThis as unknown as {
  __vektorisLogs?: ApiLog[];
  __vektorisKeys?: OrgApiKey[];
  __vektorisWebhookRules?: WebhookRule[];
  __vektorisWebhookEvents?: WebhookEventLog[];
};

const DEFAULT_LOGS: ApiLog[] = [
  {
    id: "log-seed-1",
    time: "09:10:00",
    provider: "OpenAI",
    model: "gpt-4o",
    inputTokens: 1800,
    outputTokens: 650,
    latencyMs: 610,
    costUsd: calculateCostUsd("gpt-4o", 1800, 650),
  },
  {
    id: "log-seed-2",
    time: "09:14:20",
    provider: "Anthropic",
    model: "claude-3-5-sonnet",
    inputTokens: 2400,
    outputTokens: 900,
    latencyMs: 790,
    costUsd: calculateCostUsd("claude-3-5-sonnet", 2400, 900),
  },
  {
    id: "log-seed-3",
    time: "09:18:45",
    provider: "Google",
    model: "gemini-2.5-flash",
    inputTokens: 4200,
    outputTokens: 1400,
    latencyMs: 295,
    costUsd: calculateCostUsd("gemini-2.5-flash", 4200, 1400),
  },
];

const DEFAULT_KEYS: OrgApiKey[] = [
  {
    id: "key-demo-1",
    label: "Default Command Center Key",
    department: "Platform Ops",
    key: "vk_live_demo_9912",
    createdAt: "2026-01-01",
    active: true,
  },
];

const DEFAULT_WEBHOOK_RULES: WebhookRule[] = [
  {
    id: "wh-rule-1",
    name: "P95 Latency Guardrail",
    targetUrl: "https://hooks.slack.com/services/T000/B000/VEKTORIS_SLA",
    triggerType: "latency_sla",
    thresholdValue: 750,
    active: true,
  },
];

export const telemetryStore: ApiLog[] =
  globalForVektoris.__vektorisLogs ?? [...DEFAULT_LOGS];
globalForVektoris.__vektorisLogs = telemetryStore;

export const apiKeyStore: OrgApiKey[] =
  globalForVektoris.__vektorisKeys ?? [...DEFAULT_KEYS];
globalForVektoris.__vektorisKeys = apiKeyStore;

export const webhookRuleStore: WebhookRule[] =
  globalForVektoris.__vektorisWebhookRules ?? [...DEFAULT_WEBHOOK_RULES];
globalForVektoris.__vektorisWebhookRules = webhookRuleStore;

export const webhookEventStore: WebhookEventLog[] =
  globalForVektoris.__vektorisWebhookEvents ?? [];
globalForVektoris.__vektorisWebhookEvents = webhookEventStore;

export function hasSupabaseConfig(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}

function getSupabaseHeaders(): Record<string, string> {
  const token =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";
  return {
    apikey: token,
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
}

export async function insertSupabaseRow(table: string, row: Record<string, unknown>): Promise<boolean> {
  if (!hasSupabaseConfig()) return false;
  try {
    const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const res = await fetch(`${baseUrl}/rest/v1/${table}`, {
      method: "POST",
      headers: getSupabaseHeaders(),
      body: JSON.stringify(row),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchSupabaseRows<T>(
  table: string,
  orderBy = "created_at.desc",
  limit = 100
): Promise<T[] | null> {
  if (!hasSupabaseConfig()) return null;
  try {
    const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const res = await fetch(
      `${baseUrl}/rest/v1/${table}?select=*&order=${orderBy}&limit=${limit}`,
      {
        headers: getSupabaseHeaders(),
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data) ? (data as T[]) : null;
  } catch {
    return null;
  }
}