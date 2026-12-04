"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Check,
  Copy,
  DollarSign,
  KeyRound,
  Plus,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Provider = "OpenAI" | "Anthropic" | "Google";

interface ApiLog {
  id: string;
  time: string;
  provider: Provider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  costUsd: number;
}

const DEMO_KEY = "vk_live_demo_9912";

const MODEL_META: Record<string, { provider: Provider; baseLatency: number }> = {
  "gpt-4o": { provider: "OpenAI", baseLatency: 640 },
  "claude-3-5-sonnet": { provider: "Anthropic", baseLatency: 780 },
  "gemini-2.5-flash": { provider: "Google", baseLatency: 310 },
};

export default function VektorisDashboard() {
  const [logs, setLogs] = useState<ApiLog[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>("gpt-4o");
  const [inputTokens, setInputTokens] = useState<number>(2000);
  const [outputTokens, setOutputTokens] = useState<number>(800);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [origin, setOrigin] = useState<string>("http://localhost:3000");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  const loadLogs = useCallback(async () => {
    try {
      const res = await fetch("/api/telemetry", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.logs)) {
        setLogs(data.logs);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    loadLogs();
    const interval = setInterval(loadLogs, 3000);
    return () => clearInterval(interval);
  }, [loadLogs]);

  const totals = useMemo(() => {
    const totalSpend = logs.reduce((acc, item) => acc + item.costUsd, 0);
    const totalTokens = logs.reduce(
      (acc, item) => acc + item.inputTokens + item.outputTokens,
      0
    );
    const avgLatency =
      logs.length > 0
        ? Math.round(logs.reduce((acc, item) => acc + item.latencyMs, 0) / logs.length)
        : 0;

    return { totalSpend, totalTokens, avgLatency };
  }, [logs]);

  const chartData = useMemo(() => {
    let runningSpend = 0;
    return logs.map((entry) => {
      runningSpend += entry.costUsd;
      return {
        time: entry.time,
        spend: Number(runningSpend.toFixed(4)),
        latency: entry.latencyMs,
      };
    });
  }, [logs]);

  const curlSnippet = `curl -X POST "${origin}/api/telemetry" \\
  -H "Content-Type: application/json" \\
  -H "x-vektoris-key: ${DEMO_KEY}" \\
  -d '{"provider":"OpenAI","model":"gpt-4o","inputTokens":1500,"outputTokens":600,"latencyMs":540}'`;

  async function handleCopySnippet() {
    await navigator.clipboard.writeText(curlSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleLogCall(e: React.FormEvent) {
    e.preventDefault();
    setIsSending(true);
    try {
      const meta = MODEL_META[selectedModel] ?? {
        provider: "OpenAI" as Provider,
        baseLatency: 500,
      };
      const jitter = Math.floor(Math.random() * 140) - 40;
      const latencyMs = Math.max(120, meta.baseLatency + jitter);

      await fetch("/api/telemetry", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-vektoris-key": DEMO_KEY,
        },
        body: JSON.stringify({
          provider: meta.provider,
          model: selectedModel,
          inputTokens: Math.max(1, Number(inputTokens) || 0),
          outputTokens: Math.max(1, Number(outputTokens) || 0),
          latencyMs,
        }),
      });

      await loadLogs();
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-medium mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              VEKTORIS • API COST INTELLIGENCE
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white">
              Multi-Provider LLM Spend &amp; Latency Control
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Authenticated telemetry ingestion at{" "}
              <code className="text-emerald-400">/api/telemetry</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={loadLogs}
            className="inline-flex items-center gap-2 text-xs text-slate-300 bg-slate-900 hover:bg-slate-800 border border-slate-700 px-4 py-2.5 rounded-xl transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
            Sync Live Telemetry
          </button>
        </header>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-400 text-sm">
              <span>Tracked LLM Spend</span>
              <DollarSign className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-2xl font-bold text-white mt-2">
              ${totals.totalSpend.toFixed(4)}
            </p>
            <p className="text-xs text-slate-500 mt-1">Across {logs.length} ingested requests</p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-400 text-sm">
              <span>Total Tokens Processed</span>
              <Activity className="w-4 h-4 text-sky-400" />
            </div>
            <p className="text-2xl font-bold text-white mt-2">
              {totals.totalTokens.toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-1">Prompt + completion tokens</p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-400 text-sm">
              <span>Average Latency</span>
              <Zap className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-2xl font-bold text-white mt-2">{totals.avgLatency} ms</p>
            <p className="text-xs text-slate-500 mt-1">End-to-end model response</p>
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                Cumulative Cost Curve (USD)
              </h2>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      borderRadius: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="spend"
                    stroke="#10b981"
                    fill="#10b981"
                    fillOpacity={0.2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <form
            onSubmit={handleLogCall}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-lg font-semibold text-white">Send Live Telemetry</h2>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Model</label>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              >
                <option value="gpt-4o">gpt-4o (OpenAI)</option>
                <option value="claude-3-5-sonnet">claude-3-5-sonnet (Anthropic)</option>
                <option value="gemini-2.5-flash">gemini-2.5-flash (Google)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Input Tokens</label>
              <input
                type="number"
                value={inputTokens}
                onChange={(e) => setInputTokens(Number(e.target.value))}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Output Tokens</label>
              <input
                type="number"
                value={outputTokens}
                onChange={(e) => setOutputTokens(Number(e.target.value))}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              disabled={isSending}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold py-2.5 px-4 text-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {isSending ? "Sending..." : "Ingest API Call"}
            </button>
          </form>
        </section>

        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-emerald-400" />
              Quick Integration Snippet
            </h2>
            <button
              type="button"
              onClick={handleCopySnippet}
              className="inline-flex items-center gap-1.5 text-xs bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 px-3 py-1.5 rounded-lg transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy cURL
                </>
              )}
            </button>
          </div>
          <pre className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs text-emerald-300 overflow-x-auto">
            {curlSnippet}
          </pre>
        </section>

        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 overflow-x-auto">
          <h2 className="text-lg font-semibold text-white mb-4">Ingested Telemetry Logs</h2>
          {logs.length === 0 ? (
            <p className="text-sm text-slate-400">
              No telemetry received yet. Click &ldquo;Ingest API Call&rdquo; or send a request with{" "}
              <code className="text-emerald-400">x-vektoris-key</code>.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4">Time</th>
                  <th className="py-2 pr-4">Provider</th>
                  <th className="py-2 pr-4">Model</th>
                  <th className="py-2 pr-4">Tokens (In / Out)</th>
                  <th className="py-2 pr-4">Latency</th>
                  <th className="py-2">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 pr-4 text-slate-400">{log.time}</td>
                    <td className="py-3 pr-4 font-medium text-white">{log.provider}</td>
                    <td className="py-3 pr-4 text-slate-300">{log.model}</td>
                    <td className="py-3 pr-4 text-slate-300">
                      {log.inputTokens.toLocaleString()} / {log.outputTokens.toLocaleString()}
                    </td>
                    <td className="py-3 pr-4 text-amber-300">{log.latencyMs} ms</td>
                    <td className="py-3 text-emerald-400 font-medium">
                      ${log.costUsd.toFixed(5)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}