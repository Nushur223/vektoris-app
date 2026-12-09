import fs from "fs";
import path from "path";

export type Provider = "OpenAI" | "Anthropic" | "Google";
export type VectorBackend = "Pinecone" | "pgvector" | "Qdrant" | "Weaviate";
export type AttributionModel =
  | "W-Shaped Multi-Touch"
  | "Time-Decay"
  | "First-Touch"
  | "Linear";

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

export interface VectorDocRecord {
  id: string;
  title: string;
  backend: VectorBackend;
  namespace: string;
  dimensions: number;
  tokens: number;
  content: string;
  embedding: number[];
  embeddingSource: "openai" | "gemini" | "local-semantic-128d";
  updatedAt: string;
}

export interface StreamEventRecord {
  id: string;
  timestamp: string;
  epochMs: number;
  account: string;
  channel: string;
  eventType: "pageview" | "signup" | "demo_booked" | "closed_won_arr";
  adSpendUsd: number;
  closedWonArrUsd: number;
  sourceConnector: string;
}

export interface VektorisDbState {
  logs: ApiLog[];
  vectors: VectorDocRecord[];
  streamEvents: StreamEventRecord[];
}

const DATA_FILE = path.join(process.cwd(), ".vektoris-runtime-db.json");

let memoryState: VektorisDbState | null = null;

function readDiskState(): VektorisDbState {
  if (memoryState) return memoryState;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf-8");
      const parsed = JSON.parse(raw) as Partial<VektorisDbState>;
      memoryState = {
        logs: Array.isArray(parsed.logs) ? parsed.logs : [],
        vectors: Array.isArray(parsed.vectors) ? parsed.vectors : [],
        streamEvents: Array.isArray(parsed.streamEvents) ? parsed.streamEvents : [],
      };
      return memoryState;
    }
  } catch {
    // Fallback to clean empty state on read-only serverless filesystems
  }
  memoryState = { logs: [], vectors: [], streamEvents: [] };
  return memoryState;
}

function writeDiskState(state: VektorisDbState): void {
  memoryState = state;
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), "utf-8");
  } catch {
    // Ignore on read-only serverless environments; memoryState remains active
  }
}

async function syncFromSupabaseIfConfigured(
  local: VektorisDbState
): Promise<VektorisDbState> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return local;

  try {
    const res = await fetch(
      `${url}/rest/v1/vektoris_kv_state?id=eq.primary&select=payload`,
      {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
        },
        cache: "no-store",
      }
    );
    if (!res.ok) return local;
    const rows = (await res.json()) as Array<{ payload?: VektorisDbState }>;
    if (rows?.[0]?.payload) {
      memoryState = {
        logs: rows[0].payload.logs ?? local.logs,
        vectors: rows[0].payload.vectors ?? local.vectors,
        streamEvents: rows[0].payload.streamEvents ?? local.streamEvents,
      };
      return memoryState;
    }
  } catch {
    // Keep local state if Supabase table not yet created
  }
  return local;
}

async function persistToSupabaseIfConfigured(state: VektorisDbState): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;

  try {
    await fetch(`${url}/rest/v1/vektoris_kv_state`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates",
      },
      body: JSON.stringify({
        id: "primary",
        payload: state,
        updated_at: new Date().toISOString(),
      }),
    });
  } catch {
    // Non-blocking persistence
  }
}

export async function getStore(): Promise<VektorisDbState> {
  const local = readDiskState();
  return syncFromSupabaseIfConfigured(local);
}

export async function saveStore(next: VektorisDbState): Promise<void> {
  writeDiskState(next);
  await persistToSupabaseIfConfigured(next);
}

/**
 * Generates a real dense embedding vector:
 * 1) Uses OpenAI text-embedding-3-small if OPENAI_API_KEY is configured
 * 2) Uses Google Gemini text-embedding-004 if GEMINI_API_KEY is configured
 * 3) Falls back to a deterministic 128-D hashed character + token n-gram unit vector
 */
export async function computeRealEmbedding(text: string): Promise<{
  embedding: number[];
  source: "openai" | "gemini" | "local-semantic-128d";
}> {
  const clean = text.trim().slice(0, 8000);

  if (process.env.OPENAI_API_KEY) {
    try {
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: "text-embedding-3-small",
          input: clean,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const vec = data?.data?.[0]?.embedding;
        if (Array.isArray(vec) && vec.length > 0) {
          return { embedding: vec, source: "openai" };
        }
      }
    } catch {
      // Fall through to Gemini / local semantic embedding
    }
  }

  if (process.env.GEMINI_API_KEY) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: { parts: [{ text: clean }] },
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const vec = data?.embedding?.values;
        if (Array.isArray(vec) && vec.length > 0) {
          return { embedding: vec, source: "gemini" };
        }
      }
    } catch {
      // Fall through to local semantic embedding
    }
  }

  const dims = 128;
  const vec = new Array<number>(dims).fill(0);
  const normalized = clean.toLowerCase().replace(/[^a-z0-9\s]/g, " ");
  const tokens = normalized.split(/\s+/).filter(Boolean);

  const hashBucket = (str: string, seed: number) => {
    let h = seed;
    for (let i = 0; i < str.length; i++) {
      h = (h * 31 + str.charCodeAt(i)) >>> 0;
    }
    return h % dims;
  };

  for (const tok of tokens) {
    vec[hashBucket(tok, 17)] += 1.0;
    for (let i = 0; i < tok.length - 2; i++) {
      const trigram = tok.slice(i, i + 3);
      vec[hashBucket(trigram, 53)] += 0.45;
    }
  }

  const norm = Math.sqrt(vec.reduce((acc, v) => acc + v * v, 0)) || 1;
  return {
    embedding: vec.map((v) => Number((v / norm).toFixed(6))),
    source: "local-semantic-128d",
  };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return Number(Math.max(0, Math.min(1, dot / denom)).toFixed(4));
}

/**
 * True multi-touch attribution calculation grouped by B2B Account customer journey.
 * Allocates closed_won_arr across actual touchpoints recorded for each account.
 */
export function computeMultiTouchAttribution(
  events: StreamEventRecord[],
  model: AttributionModel
) {
  const byAccount = new Map<string, StreamEventRecord[]>();
  for (const ev of events) {
    const key = ev.account.trim().toLowerCase() || "unknown";
    const list = byAccount.get(key) ?? [];
    list.push(ev);
    byAccount.set(key, list);
  }

  const channelMap = new Map<
    string,
    { channel: string; spend: number; attributedArr: number; touchpoints: number }
  >();

  for (const ev of events) {
    const cur = channelMap.get(ev.channel) ?? {
      channel: ev.channel,
      spend: 0,
      attributedArr: 0,
      touchpoints: 0,
    };
    cur.spend += ev.adSpendUsd;
    cur.touchpoints += 1;
    channelMap.set(ev.channel, cur);
  }

  for (const [, journeyRaw] of byAccount.entries()) {
    const journey = [...journeyRaw].sort((a, b) => a.epochMs - b.epochMs);
    const totalAccountArr = journey.reduce(
      (sum, e) => sum + (e.closedWonArrUsd || 0),
      0
    );
    if (totalAccountArr <= 0) continue;

    const n = journey.length;
    const weights = new Array<number>(n).fill(0);

    if (model === "First-Touch") {
      weights[0] = 1;
    } else if (model === "Linear") {
      for (let i = 0; i < n; i++) weights[i] = 1 / n;
    } else if (model === "Time-Decay") {
      let sumW = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.pow(2, i / Math.max(1, n - 1));
        weights[i] = w;
        sumW += w;
      }
      for (let i = 0; i < n; i++) weights[i] /= sumW;
    } else {
      // W-Shaped Multi-Touch: 30% First Touch, 30% Signup, 30% Demo/Close, 10% middle touches
      if (n === 1) {
        weights[0] = 1;
      } else if (n === 2) {
        weights[0] = 0.5;
        weights[1] = 0.5;
      } else {
        const signupIdx = Math.max(
          1,
          journey.findIndex((e) => e.eventType === "signup")
        );
        const midIdx = signupIdx < n - 1 ? signupIdx : Math.floor(n / 2);
        weights[0] += 0.3;
        weights[midIdx] += 0.3;
        weights[n - 1] += 0.3;
        const remainder = 0.1 / n;
        for (let i = 0; i < n; i++) weights[i] += remainder;
      }
    }

    for (let i = 0; i < n; i++) {
      const ch = journey[i].channel;
      const entry = channelMap.get(ch);
      if (entry) {
        entry.attributedArr += totalAccountArr * weights[i];
      }
    }
  }

  const byChannel = Array.from(channelMap.values())
    .map((c) => ({
      channel: c.channel,
      spend: Number(c.spend.toFixed(2)),
      arr: Number(c.attributedArr.toFixed(2)),
      touchpoints: c.touchpoints,
    }))
    .sort((a, b) => b.arr - a.arr);

  const totalSpend = byChannel.reduce((s, c) => s + c.spend, 0);
  const totalArr = byChannel.reduce((s, c) => s + c.arr, 0);
  const roas = totalSpend > 0 ? totalArr / totalSpend : 0;

  return { totalSpend, totalArr, roas, byChannel };
}