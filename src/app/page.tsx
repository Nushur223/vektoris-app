"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Check,
  Copy,
  Database,
  DollarSign,
  Download,
  Filter,
  Gauge,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Provider = "OpenAI" | "Anthropic" | "Google";
type ActiveSector = "telemetry" | "analytics";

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

const PROVIDER_COLORS: Record<Provider, string> = {
  OpenAI: "#10b981",
  Anthropic: "#f59e0b",
  Google: "#38bdf8",
};

function computePercentile(values: number[], percentile: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sorted.length) - 1)
  );
  return sorted[index];
}

export default function VektorisDashboard() {
  const [logs, setLogs] = useState<ApiLog[]>([]);
  const [activeSector, setActiveSector] = useState<ActiveSector>("telemetry");
  const [providerFilter, setProviderFilter] = useState<string>("ALL");
  const [budgetCapUsd, setBudgetCapUsd] = useState<number>(0.25);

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

  const filteredLogs = useMemo(() => {
    if (providerFilter === "ALL") return logs;
    return logs.filter((item) => item.provider === providerFilter);
  }, [logs, providerFilter]);

  const totals = useMemo(() => {
    const totalSpend = filteredLogs.reduce((acc, item) => acc + item.costUsd, 0);
    const totalTokens = filteredLogs.reduce(
      (acc, item) => acc + item.inputTokens + item.outputTokens,
      0
    );
    const latencies = filteredLogs.map((item) => item.latencyMs);
    const avgLatency =
      latencies.length > 0
        ? Math.round(latencies.reduce((acc, val) => acc + val, 0) / latencies.length)
        : 0;
    const p50Latency = computePercentile(latencies, 50);
    const p95Latency = computePercentile(latencies, 95);
    const costPer1kTokens =
      totalTokens > 0 ? (totalSpend / totalTokens) * 1000 : 0;

    return {
      totalSpend,
      totalTokens,
      avgLatency,
      p50Latency,
      p95Latency,
      costPer1kTokens,
    };
  }, [filteredLogs]);

  const globalSpend = useMemo(
    () => logs.reduce((acc, item) => acc + item.costUsd, 0),
    [logs]
  );

  const budgetUsagePct = useMemo(() => {
    if (budgetCapUsd <= 0) return 0;
    return Math.min(100, Math.round((globalSpend / budgetCapUsd) * 100));
  }, [globalSpend, budgetCapUsd]);

  const chartData = useMemo(() => {
    let runningSpend = 0;
    return filteredLogs.map((entry) => {
      runningSpend += entry.costUsd;
      return {
        time: entry.time,
        spend: Number(runningSpend.toFixed(4)),
        latency: entry.latencyMs,
      };
    });
  }, [filteredLogs]);

  const providerAnalytics = useMemo(() => {
    const map = new Map<
      Provider,
      { provider: Provider; requests: number; tokens: number; spend: number; avgLatency: number }
    >();

    for (const log of logs) {
      const existing = map.get(log.provider) ?? {
        provider: log.provider,
        requests: 0,
        tokens: 0,
        spend: 0,
        avgLatency: 0,
      };
      const nextRequests = existing.requests + 1;
      existing.avgLatency = Math.round(
        (existing.avgLatency * existing.requests + log.latencyMs) / nextRequests
      );
      existing.requests = nextRequests;
      existing.tokens += log.inputTokens + log.outputTokens;
      existing.spend += log.costUsd;
      map.set(log.provider, existing);
    }

    return Array.from(map.values()).map((row) => ({
      ...row,
      spendRounded: Number(row.spend.toFixed(5)),
      efficiencyPer1k:
        row.tokens > 0 ? Number(((row.spend / row.tokens) * 1000).toFixed(5)) : 0,
    }));
  }, [logs]);

  const modelLeaderboard = useMemo(() => {
    const map = new Map<
      string,
      {
        model: string;
        provider: Provider;
        calls: number;
        totalTokens: number;
        totalCost: number;
        p95Latency: number;
        latencies: number[];
      }
    >();

    for (const log of logs) {
      const cur = map.get(log.model) ?? {
        model: log.model,
        provider: log.provider,
        calls: 0,
        totalTokens: 0,
        totalCost: 0,
        p95Latency: 0,
        latencies: [],
      };
      cur.calls += 1;
      cur.totalTokens += log.inputTokens + log.outputTokens;
      cur.totalCost += log.costUsd;
      cur.latencies.push(log.latencyMs);
      map.set(log.model, cur);
    }

    return Array.from(map.values())
      .map((item) => ({
        ...item,
        p95Latency: computePercentile(item.latencies, 95),
        costPer1k:
          item.totalTokens > 0 ? (item.totalCost / item.totalTokens) * 1000 : 0,
      }))
      .sort((a, b) => b.totalCost - a.totalCost);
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

  function handleExportCsv() {
    const headers = [
      "id",
      "time",
      "provider",
      "model",
      "inputTokens",
      "outputTokens",
      "latencyMs",
      "costUsd",
    ];
    const rows = filteredLogs.map((l) =>
      [
        l.id,
        l.time,
        l.provider,
        l.model,
        l.inputTokens,
        l.outputTokens,
        l.latencyMs,
        l.costUsd.toFixed(6),
      ].join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vektoris-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
      <div className="max-w-7xl mx-auto space-y-8">
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-medium mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              VEKTORIS ENTERPRISE • AI OBSERVABILITY &amp; DATA ANALYTICS
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white">
              AI Spend Governance &amp; Data Intelligence Suite
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Real-time LLM ingestion at{" "}
              <code className="text-emerald-400">/api/telemetry</code> paired with
              warehouse-grade cost, latency, and efficiency analytics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1">
              <button
                type="button"
                onClick={() => setActiveSector("telemetry")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeSector === "telemetry"
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                Live Telemetry
              </button>
              <button
                type="button"
                onClick={() => setActiveSector("analytics")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeSector === "analytics"
                    ? "bg-sky-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Data Analytics Sector
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 text-xs text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700 px-3.5 py-2.5 rounded-xl transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={loadLogs}
              className="inline-flex items-center gap-1.5 text-xs text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700 px-3.5 py-2.5 rounded-xl transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
              Sync
            </button>
          </div>
        </header>

        {/* Enterprise Budget Guardrail & Filter Bar */}
        <section className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <Filter className="w-3.5 h-3.5 text-sky-400" />
              Provider Slice:
            </div>
            {(["ALL", "OpenAI", "Anthropic", "Google"] as const).map((prov) => (
              <button
                key={prov}
                type="button"
                onClick={() => setProviderFilter(prov)}
                className={`px-3 py-1 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  providerFilter === prov
                    ? "bg-slate-800 border-emerald-500/60 text-emerald-300"
                    : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
                }`}
              >
                {prov}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <ShieldAlert
                className={`w-4 h-4 ${
                  globalSpend >= budgetCapUsd ? "text-rose-400" : "text-emerald-400"
                }`}
              />
              <span>Org Spend Cap ($):</span>
              <input
                type="number"
                step="0.05"
                min="0.01"
                value={budgetCapUsd}
                onChange={(e) => setBudgetCapUsd(Math.max(0.01, Number(e.target.value)))}
                className="w-20 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-white"
              />
            </div>
            <div className="w-36 h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  budgetUsagePct >= 90
                    ? "bg-rose-500"
                    : budgetUsagePct >= 70
                    ? "bg-amber-400"
                    : "bg-emerald-500"
                }`}
                style={{ width: `${budgetUsagePct}%` }}
              />
            </div>
            <span className="text-xs font-mono text-slate-300">
              {budgetUsagePct}% used
            </span>
          </div>
        </section>

        {globalSpend >= budgetCapUsd && (
          <div className="flex items-center gap-3 rounded-2xl bg-rose-500/10 border border-rose-500/40 px-4 py-3 text-xs text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              <strong>Budget Guardrail Alert:</strong> Cumulative spend ($
              {globalSpend.toFixed(4)}) has reached your organization threshold ($
              {budgetCapUsd.toFixed(2)}). Consider routing high-volume workloads to{" "}
              <code className="text-emerald-300">gemini-2.5-flash</code>.
            </span>
          </div>
        )}

        {/* Executive KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-400 text-sm">
              <span>Tracked LLM Spend</span>
              <DollarSign className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-2xl font-bold text-white mt-2">
              ${totals.totalSpend.toFixed(4)}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Across {filteredLogs.length} filtered requests
            </p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-400 text-sm">
              <span>Total Tokens Processed</span>
              <Database className="w-4 h-4 text-sky-400" />
            </div>
            <p className="text-2xl font-bold text-white mt-2">
              {totals.totalTokens.toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              ${totals.costPer1kTokens.toFixed(5)} / 1K tokens
            </p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-400 text-sm">
              <span>Mean / P50 Latency</span>
              <Zap className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-2xl font-bold text-white mt-2">
              {totals.avgLatency} ms
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Median (P50): {totals.p50Latency} ms
            </p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-400 text-sm">
              <span>Tail Latency (P95 SLA)</span>
              <Gauge className="w-4 h-4 text-purple-400" />
            </div>
            <p className="text-2xl font-bold text-white mt-2">
              {totals.p95Latency} ms
            </p>
            <p className="text-xs text-slate-500 mt-1">
              95th percentile SLA benchmark
            </p>
          </div>
        </section>

        {activeSector === "analytics" ? (
          /* DATA ANALYTICS SECTOR */
          <section className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-sky-400" />
                    Spend Attribution by Provider (USD)
                  </h2>
                  <span className="text-xs text-slate-400">BI Warehouse View</span>
                </div>
                <div className="h-64 w-full">
                  {providerAnalytics.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500">
                      Ingest telemetry calls to populate provider attribution analytics.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={providerAnalytics}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="provider" stroke="#94a3b8" fontSize={12} />
                        <YAxis stroke="#94a3b8" fontSize={12} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0f172a",
                            borderColor: "#334155",
                            borderRadius: "12px",
                          }}
                        />
                        <Bar dataKey="spendRounded" name="Spend ($)" radius={[8, 8, 0, 0]}>
                          {providerAnalytics.map((entry) => (
                            <Cell
                              key={entry.provider}
                              fill={PROVIDER_COLORS[entry.provider]}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-emerald-400" />
                    Model Unit Economics &amp; SLA Matrix
                  </h2>
                  <span className="text-xs text-slate-400">Cost / 1K &amp; P95</span>
                </div>
                {modelLeaderboard.length === 0 ? (
                  <p className="text-xs text-slate-500 py-12 text-center">
                    No model runs recorded yet. Switch to Live Telemetry or ingest a call below.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2 pr-3">Model</th>
                          <th className="py-2 pr-3">Calls</th>
                          <th className="py-2 pr-3">Tokens</th>
                          <th className="py-2 pr-3">P95 SLA</th>
                          <th className="py-2 pr-3">$/1K Tok</th>
                          <th className="py-2">Total Spend</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {modelLeaderboard.map((row) => (
                          <tr key={row.model}>
                            <td className="py-3 pr-3 font-semibold text-white">
                              {row.model}
                            </td>
                            <td className="py-3 pr-3 text-slate-300">{row.calls}</td>
                            <td className="py-3 pr-3 text-slate-300">
                              {row.totalTokens.toLocaleString()}
                            </td>
                            <td className="py-3 pr-3 text-amber-300">
                              {row.p95Latency} ms
                            </td>
                            <td className="py-3 pr-3 text-sky-300">
                              ${row.costPer1k.toFixed(5)}
                            </td>
                            <td className="py-3 text-emerald-400 font-semibold">
                              ${row.totalCost.toFixed(5)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </section>
        ) : (
          /* LIVE TELEMETRY SECTOR */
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
                  <option value="claude-3-5-sonnet">
                    claude-3-5-sonnet (Anthropic)
                  </option>
                  <option value="gemini-2.5-flash">
                    gemini-2.5-flash (Google)
                  </option>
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
                <label className="block text-xs text-slate-400 mb-1">
                  Output Tokens
                </label>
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
        )}

        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-emerald-400" />
              Enterprise SDK / Webhook Integration Snippet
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
          <h2 className="text-lg font-semibold text-white mb-4">
            Ingested Telemetry Audit Ledger ({filteredLogs.length})
          </h2>
          {filteredLogs.length === 0 ? (
            <p className="text-sm text-slate-400">
              No telemetry matching this filter yet. Click &ldquo;Ingest API Call&rdquo; or
              send a request with <code className="text-emerald-400">x-vektoris-key</code>.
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
                {filteredLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 pr-4 text-slate-400">{log.time}</td>
                    <td className="py-3 pr-4 font-medium text-white">{log.provider}</td>
                    <td className="py-3 pr-4 text-slate-300">{log.model}</td>
                    <td className="py-3 pr-4 text-slate-300">
                      {log.inputTokens.toLocaleString()} /{" "}
                      {log.outputTokens.toLocaleString()}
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