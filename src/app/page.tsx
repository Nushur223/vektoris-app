"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BellRing,
  Calculator,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  DollarSign,
  Download,
  FileSpreadsheet,
  Filter,
  Gauge,
  KeyRound,
  Layers,
  Lightbulb,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  Upload,
  Wand2,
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
import { getPythonSdk, getTypeScriptSdk } from "@/lib/sdkTemplates";

type Provider = "OpenAI" | "Anthropic" | "Google";
type ActiveSector = "telemetry" | "analytics" | "vault" | "webhooks";
type SdkLanguage = "typescript" | "python" | "curl";
type AnalysisGoal =
  | "cost_optimization"
  | "sla_bottlenecks"
  | "anomaly_detection"
  | "executive_discovery";
type DataSourceMode = "telemetry" | "external_csv";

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

interface OrgApiKey {
  id: string;
  label: string;
  department: string;
  key: string;
  createdAt: string;
  active: boolean;
}

interface WebhookRule {
  id: string;
  name: string;
  targetUrl: string;
  triggerType: "spend_cap" | "latency_sla" | "any_anomaly";
  thresholdValue: number;
  active: boolean;
}

interface WebhookEventLog {
  id: string;
  time: string;
  ruleName: string;
  triggerType: string;
  summary: string;
  deliveryStatus: "dispatched" | "simulated" | "failed";
}

type RawRecord = Record<string, string | number | null>;

interface CleaningReport {
  originalCount: number;
  cleanedCount: number;
  duplicatesRemoved: number;
  missingFilled: number;
  invalidFixed: number;
  qualityScoreBefore: number;
  qualityScoreAfter: number;
  isCleaned: boolean;
}

interface ColumnStats {
  column: string;
  count: number;
  mean: number;
  median: number;
  stdDev: number;
  min: number;
  max: number;
  outlierCount: number;
  trendSlope: number;
}

const DEMO_KEY = "vk_live_demo_9912";

const MODEL_META: Record<string, { provider: Provider; baseLatency: number }> = {
  "gpt-4o": { provider: "OpenAI", baseLatency: 640 },
  "claude-3-5-sonnet": { provider: "Anthropic", baseLatency: 780 },
  "gemini-2.5-flash": { provider: "Google", baseLatency: 310 },
};

const GOAL_META: Record<
  AnalysisGoal,
  { title: string; question: string; focusMetric: string }
> = {
  cost_optimization: {
    title: "Cost & Unit Economics Optimization",
    question:
      "Where are we overpaying per transaction/token and which segments maximize ROI?",
    focusMetric: "Spend Efficiency & Marginal Cost",
  },
  sla_bottlenecks: {
    title: "SLA & Latency Bottleneck Diagnosis",
    question:
      "Which endpoints, models, or operations breach P95 latency targets under load?",
    focusMetric: "P95 Tail Latency & Throughput",
  },
  anomaly_detection: {
    title: "Statistical Anomaly & Outlier Detection",
    question:
      "Which records deviate >2 standard deviations (Z-score) from normal operating baselines?",
    focusMetric: "Z-Score Outliers & Variance",
  },
  executive_discovery: {
    title: "General Executive Discovery & Forecasting",
    question:
      "What are the primary growth trajectories, correlations, and actionable takeaways?",
    focusMetric: "Trend Slope & Category Share",
  },
};

const SAMPLE_DIRTY_CSV = `department,region,requests,latency_ms,spend_usd,satisfaction_score
Engineering,North America,1420,410,18.40,94
Engineering,North America,1420,410,18.40,94
Customer Support,Europe,3890,290,12.15,91
Data Science,Asia Pacific,980,820,44.90,88
Marketing,North America,610,,7.30,85
Sales Ops,Europe,2150,340,15.80,
Finance,North America,430,1950,39.20,76
Data Science,Asia Pacific,980,820,44.90,88
Product AI,Europe,3100,315,21.05,95
Security,Middle East,520,610,14.60,89`;

function computePercentile(values: number[], percentile: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sorted.length) - 1)
  );
  return sorted[index];
}

function parseCsvText(rawText: string): RawRecord[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(",");
    const row: RawRecord = {};
    headers.forEach((header, idx) => {
      const val = (cells[idx] ?? "").trim();
      if (val === "" || val.toLowerCase() === "null" || val.toLowerCase() === "na") {
        row[header] = null;
      } else if (!Number.isNaN(Number(val))) {
        row[header] = Number(val);
      } else {
        row[header] = val;
      }
    });
    return row;
  });
}

export default function VektorisDashboard() {
  const [logs, setLogs] = useState<ApiLog[]>([]);
  const [apiKeys, setApiKeys] = useState<OrgApiKey[]>([]);
  const [webhookRules, setWebhookRules] = useState<WebhookRule[]>([]);
  const [webhookEvents, setWebhookEvents] = useState<WebhookEventLog[]>([]);
  const [activeSector, setActiveSector] = useState<ActiveSector>("analytics");
  const [sdkLang, setSdkLang] = useState<SdkLanguage>("typescript");
  const [providerFilter, setProviderFilter] = useState<string>("ALL");
  const [budgetCapUsd, setBudgetCapUsd] = useState<number>(0.25);

  const [dailyVolumeMultiplier, setDailyVolumeMultiplier] = useState<number>(25);
  const [smartRoutingSharePct, setSmartRoutingSharePct] = useState<number>(45);

  const [newKeyLabel, setNewKeyLabel] = useState<string>("Production Inference Key");
  const [newKeyDept, setNewKeyDept] = useState<string>("Engineering");
  const [activeIngestKey, setActiveIngestKey] = useState<string>(DEMO_KEY);
  const [isCreatingKey, setIsCreatingKey] = useState<boolean>(false);

  const [whName, setWhName] = useState<string>("CFO Spend Spike Alert");
  const [whUrl, setWhUrl] = useState<string>(
    "https://hooks.slack.com/services/T000/B000/VEKTORIS_DEMO"
  );
  const [whTrigger, setWhTrigger] = useState<WebhookRule["triggerType"]>("latency_sla");
  const [whThreshold, setWhThreshold] = useState<number>(750);
  const [isSavingWh, setIsSavingWh] = useState<boolean>(false);

  const [selectedModel, setSelectedModel] = useState<string>("gpt-4o");
  const [inputTokens, setInputTokens] = useState<number>(2000);
  const [outputTokens, setOutputTokens] = useState<number>(800);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [origin, setOrigin] = useState<string>("http://localhost:3000");

  const [analysisGoal, setAnalysisGoal] = useState<AnalysisGoal>("cost_optimization");
  const [dataSourceMode, setDataSourceMode] = useState<DataSourceMode>("telemetry");
  const [externalRecords, setExternalRecords] = useState<RawRecord[]>(() =>
    parseCsvText(SAMPLE_DIRTY_CSV)
  );
  const [externalDatasetName, setExternalDatasetName] = useState<string>(
    "enterprise_ai_ops_q4.csv"
  );
  const [applyCleaning, setApplyCleaning] = useState<boolean>(true);
  const [selectedMetricCol, setSelectedMetricCol] = useState<string>("");
  const [selectedGroupCol, setSelectedGroupCol] = useState<string>("");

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

  const loadKeys = useCallback(async () => {
    try {
      const res = await fetch("/api/keys", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.keys)) {
        setApiKeys(data.keys);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const loadWebhooks = useCallback(async () => {
    try {
      const res = await fetch("/api/webhooks", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.rules)) setWebhookRules(data.rules);
      if (Array.isArray(data.events)) setWebhookEvents(data.events);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    loadLogs();
    loadKeys();
    loadWebhooks();
    const interval = setInterval(() => {
      loadLogs();
      loadKeys();
      loadWebhooks();
    }, 3000);
    return () => clearInterval(interval);
  }, [loadLogs, loadKeys, loadWebhooks]);

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault();
    setIsCreatingKey(true);
    try {
      const res = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: newKeyLabel,
          department: newKeyDept,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.keys)) setApiKeys(data.keys);
        if (data.apiKey?.key) setActiveIngestKey(data.apiKey.key);
      }
    } finally {
      setIsCreatingKey(false);
    }
  }

  async function handleToggleKey(id: string, nextActive: boolean) {
    const res = await fetch("/api/keys", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, active: nextActive }),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.keys)) setApiKeys(data.keys);
    }
  }

  async function handleCreateWebhook(e: React.FormEvent) {
    e.preventDefault();
    setIsSavingWh(true);
    try {
      const res = await fetch("/api/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          name: whName,
          targetUrl: whUrl,
          triggerType: whTrigger,
          thresholdValue: Number(whThreshold),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.rules)) setWebhookRules(data.rules);
        if (Array.isArray(data.events)) setWebhookEvents(data.events);
      }
    } finally {
      setIsSavingWh(false);
    }
  }

  async function handleToggleWebhook(id: string, nextActive: boolean) {
    const res = await fetch("/api/webhooks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, active: nextActive }),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.rules)) setWebhookRules(data.rules);
    }
  }

  async function handleTestWebhook() {
    const res = await fetch("/api/webhooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "test" }),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.events)) setWebhookEvents(data.events);
    }
  }

  const rawDataset: RawRecord[] = useMemo(() => {
    if (dataSourceMode === "external_csv") {
      return externalRecords;
    }
    return logs.map((l) => ({
      time: l.time,
      provider: l.provider,
      model: l.model,
      input_tokens: l.inputTokens,
      output_tokens: l.outputTokens,
      total_tokens: l.inputTokens + l.outputTokens,
      latency_ms: l.latencyMs,
      cost_usd: Number(l.costUsd.toFixed(6)),
    }));
  }, [dataSourceMode, externalRecords, logs]);

  const { preparedDataset, cleaningReport } = useMemo<{
    preparedDataset: RawRecord[];
    cleaningReport: CleaningReport;
  }>(() => {
    const originalCount = rawDataset.length;
    if (originalCount === 0) {
      return {
        preparedDataset: [],
        cleaningReport: {
          originalCount: 0,
          cleanedCount: 0,
          duplicatesRemoved: 0,
          missingFilled: 0,
          invalidFixed: 0,
          qualityScoreBefore: 100,
          qualityScoreAfter: 100,
          isCleaned: applyCleaning,
        },
      };
    }

    const keys = Object.keys(rawDataset[0]);
    let missingCells = 0;
    let invalidCells = 0;

    const colMedians: Record<string, number> = {};
    for (const key of keys) {
      const nums = rawDataset
        .map((r) => r[key])
        .filter((v): v is number => typeof v === "number" && !Number.isNaN(v));
      if (nums.length > 0) {
        colMedians[key] = computePercentile(nums, 50);
      }
    }

    const seenSignatures = new Set<string>();
    let duplicatesRemoved = 0;
    let missingFilled = 0;
    let invalidFixed = 0;
    const cleanedRows: RawRecord[] = [];

    for (const row of rawDataset) {
      for (const key of keys) {
        const val = row[key];
        if (val === null || val === undefined || val === "") {
          missingCells += 1;
        } else if (typeof val === "number" && (Number.isNaN(val) || val < 0)) {
          invalidCells += 1;
        }
      }

      const sig = JSON.stringify(row);
      if (seenSignatures.has(sig)) {
        duplicatesRemoved += 1;
        if (applyCleaning) continue;
      }
      seenSignatures.add(sig);

      const nextRow: RawRecord = { ...row };
      if (applyCleaning) {
        for (const key of keys) {
          const val = nextRow[key];
          if (val === null || val === undefined || val === "") {
            if (key in colMedians) {
              nextRow[key] = Number(colMedians[key].toFixed(4));
            } else {
              nextRow[key] = "Unknown";
            }
            missingFilled += 1;
          } else if (typeof val === "number" && (Number.isNaN(val) || val < 0)) {
            nextRow[key] = colMedians[key] ?? 0;
            invalidFixed += 1;
          }
        }
      }
      cleanedRows.push(nextRow);
    }

    const totalCells = originalCount * Math.max(1, keys.length);
    const defectWeight =
      missingCells + invalidCells + duplicatesRemoved * keys.length;
    const qualityScoreBefore = Math.max(
      10,
      Math.min(100, Math.round(100 - (defectWeight / totalCells) * 100))
    );
    const qualityScoreAfter = applyCleaning ? 100 : qualityScoreBefore;

    return {
      preparedDataset: cleanedRows,
      cleaningReport: {
        originalCount,
        cleanedCount: cleanedRows.length,
        duplicatesRemoved,
        missingFilled,
        invalidFixed,
        qualityScoreBefore,
        qualityScoreAfter,
        isCleaned: applyCleaning,
      },
    };
  }, [rawDataset, applyCleaning]);

  const { numericColumns, categoricalColumns } = useMemo(() => {
    if (preparedDataset.length === 0) {
      return { numericColumns: [] as string[], categoricalColumns: [] as string[] };
    }
    const keys = Object.keys(preparedDataset[0]);
    const nums: string[] = [];
    const cats: string[] = [];

    for (const key of keys) {
      const sampleVals = preparedDataset
        .map((r) => r[key])
        .filter((v) => v !== null && v !== undefined);
      const numericRatio =
        sampleVals.length > 0
          ? sampleVals.filter((v) => typeof v === "number").length / sampleVals.length
          : 0;
      if (numericRatio >= 0.6) {
        nums.push(key);
      } else {
        cats.push(key);
      }
    }
    return { numericColumns: nums, categoricalColumns: cats };
  }, [preparedDataset]);

  const activeMetricCol = useMemo(() => {
    if (selectedMetricCol && numericColumns.includes(selectedMetricCol)) {
      return selectedMetricCol;
    }
    return (
      numericColumns.find((c) => c.includes("cost") || c.includes("spend")) ??
      numericColumns[0] ??
      ""
    );
  }, [selectedMetricCol, numericColumns]);

  const activeGroupCol = useMemo(() => {
    if (selectedGroupCol && categoricalColumns.includes(selectedGroupCol)) {
      return selectedGroupCol;
    }
    return (
      categoricalColumns.find(
        (c) => c === "model" || c === "department" || c === "provider"
      ) ??
      categoricalColumns[0] ??
      ""
    );
  }, [selectedGroupCol, categoricalColumns]);

  const columnModels: ColumnStats[] = useMemo(() => {
    return numericColumns.map((col) => {
      const vals = preparedDataset
        .map((r) => r[col])
        .filter((v): v is number => typeof v === "number" && !Number.isNaN(v));

      const count = vals.length;
      if (count === 0) {
        return {
          column: col,
          count: 0,
          mean: 0,
          median: 0,
          stdDev: 0,
          min: 0,
          max: 0,
          outlierCount: 0,
          trendSlope: 0,
        };
      }

      const mean = vals.reduce((a, b) => a + b, 0) / count;
      const median = computePercentile(vals, 50);
      const variance =
        vals.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / count;
      const stdDev = Math.sqrt(variance);
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const outlierCount =
        stdDev > 0
          ? vals.filter((v) => Math.abs((v - mean) / stdDev) > 1.8).length
          : 0;

      const xMean = (count - 1) / 2;
      let num = 0;
      let den = 0;
      vals.forEach((y, x) => {
        num += (x - xMean) * (y - mean);
        den += Math.pow(x - xMean, 2);
      });
      const trendSlope = den > 0 ? num / den : 0;

      return {
        column: col,
        count,
        mean,
        median,
        stdDev,
        min,
        max,
        outlierCount,
        trendSlope,
      };
    });
  }, [numericColumns, preparedDataset]);

  const groupedChartData = useMemo(() => {
    if (!activeGroupCol || !activeMetricCol || preparedDataset.length === 0) {
      return [];
    }
    const agg = new Map<string, { group: string; total: number; count: number }>();
    for (const row of preparedDataset) {
      const g = String(row[activeGroupCol] ?? "Unknown");
      const val =
        typeof row[activeMetricCol] === "number" ? (row[activeMetricCol] as number) : 0;
      const cur = agg.get(g) ?? { group: g, total: 0, count: 0 };
      cur.total += val;
      cur.count += 1;
      agg.set(g, cur);
    }
    return Array.from(agg.values())
      .map((item) => ({
        group: item.group,
        total: Number(item.total.toFixed(4)),
        average: Number((item.total / Math.max(1, item.count)).toFixed(4)),
        count: item.count,
      }))
      .sort((a, b) => b.total - a.total);
  }, [activeGroupCol, activeMetricCol, preparedDataset]);

  const finopsSimulation = useMemo(() => {
    const baseDailySpend =
      logs.length > 0
        ? logs.reduce((acc, l) => acc + l.costUsd, 0) * dailyVolumeMultiplier
        : 12.5;
    const routingDiscountFactor = 1 - (smartRoutingSharePct / 100) * 0.65;
    const optimizedDailySpend = baseDailySpend * routingDiscountFactor;

    const horizons = [
      { horizon: "Day 1", baseline: baseDailySpend, optimized: optimizedDailySpend },
      {
        horizon: "Day 30",
        baseline: baseDailySpend * 30,
        optimized: optimizedDailySpend * 30,
      },
      {
        horizon: "Day 60",
        baseline: baseDailySpend * 60,
        optimized: optimizedDailySpend * 60,
      },
      {
        horizon: "Day 90",
        baseline: baseDailySpend * 90,
        optimized: optimizedDailySpend * 90,
      },
    ];

    const ninetyDaySavings = baseDailySpend * 90 - optimizedDailySpend * 90;

    return {
      horizons: horizons.map((h) => ({
        ...h,
        baseline: Number(h.baseline.toFixed(2)),
        optimized: Number(h.optimized.toFixed(2)),
      })),
      ninetyDaySavings,
      projectedMonthlyBaseline: baseDailySpend * 30,
      projectedMonthlyOptimized: optimizedDailySpend * 30,
    };
  }, [logs, dailyVolumeMultiplier, smartRoutingSharePct]);

  const executiveInsights = useMemo(() => {
    if (preparedDataset.length === 0) {
      return [
        "No records loaded yet. Switch to External Sample CSV or ingest live telemetry to run the 5-stage analysis pipeline.",
      ];
    }

    const insights: string[] = [];
    const topGroup = groupedChartData[0];
    const bottomGroup = groupedChartData[groupedChartData.length - 1];
    const primaryStat = columnModels.find((c) => c.column === activeMetricCol);

    if (cleaningReport.duplicatesRemoved > 0 || cleaningReport.missingFilled > 0) {
      insights.push(
        applyCleaning
          ? `Data Hygiene Applied: Removed ${cleaningReport.duplicatesRemoved} duplicate row(s) and imputed ${cleaningReport.missingFilled} missing cell(s), lifting dataset integrity from ${cleaningReport.qualityScoreBefore}% to 100%.`
          : `Data Hygiene Warning: ${cleaningReport.duplicatesRemoved} duplicate row(s) and ${cleaningReport.missingFilled} missing value(s) remain uncleaned (${cleaningReport.qualityScoreBefore}% health) and may skew averages.`
      );
    }

    if (topGroup && bottomGroup && topGroup.group !== bottomGroup.group) {
      insights.push(
        `Concentration Driver: "${topGroup.group}" leads ${activeMetricCol} at ${topGroup.total.toLocaleString()} (${topGroup.count} records), outpacing "${bottomGroup.group}" (${bottomGroup.total.toLocaleString()}).`
      );
    }

    if (primaryStat) {
      const direction =
        primaryStat.trendSlope > 0.0001
          ? "upward trajectory"
          : primaryStat.trendSlope < -0.0001
          ? "downward trajectory"
          : "stable baseline";
      insights.push(
        `Statistical Modeling (${primaryStat.column}): Mean = ${primaryStat.mean.toFixed(
          3
        )}, Median = ${primaryStat.median.toFixed(
          3
        )}, StdDev = ${primaryStat.stdDev.toFixed(
          3
        )} across a ${direction} (${primaryStat.outlierCount} statistical outlier(s) detected).`
      );
    }

    insights.push(
      `FinOps 90-Day Projection: Routing ${smartRoutingSharePct}% of routine traffic to efficient tiers saves ~$${finopsSimulation.ninetyDaySavings.toFixed(
        2
      )} over 90 days.`
    );

    return insights;
  }, [
    preparedDataset.length,
    groupedChartData,
    columnModels,
    activeMetricCol,
    cleaningReport,
    applyCleaning,
    smartRoutingSharePct,
    finopsSimulation.ninetyDaySavings,
  ]);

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

  const curlSnippet = `curl -X POST "${origin}/api/telemetry" \\
  -H "Content-Type: application/json" \\
  -H "x-vektoris-key: ${activeIngestKey}" \\
  -d '{"provider":"OpenAI","model":"gpt-4o","inputTokens":1500,"outputTokens":600,"latencyMs":540}'`;

  const activeSdkCode = useMemo(() => {
    if (sdkLang === "typescript") return getTypeScriptSdk(origin, activeIngestKey);
    if (sdkLang === "python") return getPythonSdk(origin, activeIngestKey);
    return curlSnippet;
  }, [sdkLang, origin, activeIngestKey, curlSnippet]);

  async function handleCopySnippet() {
    await navigator.clipboard.writeText(activeSdkCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownloadSdkFile() {
    const filename =
      sdkLang === "typescript"
        ? "vektoris.ts"
        : sdkLang === "python"
        ? "vektoris.py"
        : "vektoris-ingest.sh";
    const blob = new Blob([activeSdkCode], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setExternalDatasetName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result ?? "");
      if (file.name.endsWith(".json")) {
        try {
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed)) {
            setExternalRecords(parsed);
            setDataSourceMode("external_csv");
          }
        } catch {
          // Ignore malformed JSON
        }
      } else {
        const parsed = parseCsvText(content);
        if (parsed.length > 0) {
          setExternalRecords(parsed);
          setDataSourceMode("external_csv");
        }
      }
    };
    reader.readAsText(file);
  }

  function handleExportExecutiveReport() {
    const goalInfo = GOAL_META[analysisGoal];
    const lines = [
      `# VEKTORIS ENTERPRISE DATA ANALYSIS REPORT`,
      `Generated: ${new Date().toISOString()}`,
      `Dataset Source: ${
        dataSourceMode === "external_csv" ? externalDatasetName : "Live AI Telemetry Stream"
      }`,
      ``,
      `## 1. Defined Goal`,
      `- Objective: ${goalInfo.title}`,
      `- Core Question: ${goalInfo.question}`,
      ``,
      `## 2. Data Collection & Cleaning Summary`,
      `- Raw Records Collected: ${cleaningReport.originalCount}`,
      `- Clean Records Modeled: ${cleaningReport.cleanedCount}`,
      `- Duplicates Removed: ${cleaningReport.duplicatesRemoved}`,
      `- Missing Values Imputed: ${cleaningReport.missingFilled}`,
      `- Integrity Score: ${cleaningReport.qualityScoreBefore}% -> ${cleaningReport.qualityScoreAfter}%`,
      ``,
      `## 3. Statistical Modeling Summary`,
      ...columnModels.map(
        (m) =>
          `- **${m.column}**: Mean=${m.mean.toFixed(4)}, Median=${m.median.toFixed(
            4
          )}, StdDev=${m.stdDev.toFixed(4)}, Range=[${m.min}..${m.max}], Outliers=${
            m.outlierCount
          }`
      ),
      ``,
      `## 4. Executive Insights & Decision Recommendations`,
      ...executiveInsights.map((ins) => `- ${ins}`),
    ];

    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vektoris-executive-report-${new Date().toISOString().slice(0, 10)}.md`;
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
          "x-vektoris-key": activeIngestKey,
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
      await loadWebhooks();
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
              VEKTORIS ENTERPRISE • TELEMETRY, ANALYTICS, VAULT &amp; WEBHOOKS
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white">
              Enterprise Intelligence &amp; Decision Command Center
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              5-stage data analytics, multi-provider LLM cost observability, key
              governance, and automated SLA alerting.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex flex-wrap rounded-xl bg-slate-900 border border-slate-800 p-1">
              <button
                type="button"
                onClick={() => setActiveSector("analytics")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeSector === "analytics"
                    ? "bg-sky-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Data Analytics
              </button>
              <button
                type="button"
                onClick={() => setActiveSector("telemetry")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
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
                onClick={() => setActiveSector("vault")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeSector === "vault"
                    ? "bg-amber-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                Key Vault ({apiKeys.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveSector("webhooks")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeSector === "webhooks"
                    ? "bg-rose-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <BellRing className="w-3.5 h-3.5" />
                Alerts ({webhookEvents.length})
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportExecutiveReport}
              className="inline-flex items-center gap-1.5 text-xs text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700 px-3.5 py-2.5 rounded-xl transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              Export Report
            </button>

            <button
              type="button"
              onClick={() => {
                loadLogs();
                loadKeys();
                loadWebhooks();
              }}
              className="inline-flex items-center gap-1.5 text-xs text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700 px-3.5 py-2.5 rounded-xl transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
              Sync
            </button>
          </div>
        </header>

        {activeSector === "webhooks" ? (
          <div className="space-y-6">
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form
                onSubmit={handleCreateWebhook}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-white">
                    Configure Alert Webhook
                  </h2>
                  <BellRing className="w-4 h-4 text-rose-400" />
                </div>
                <p className="text-xs text-slate-400">
                  Auto-dispatch JSON alert payloads to Slack, Discord, or PagerDuty when
                  live telemetry breaches thresholds.
                </p>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Rule Name</label>
                  <input
                    type="text"
                    required
                    value={whName}
                    onChange={(e) => setWhName(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Trigger Condition
                  </label>
                  <select
                    value={whTrigger}
                    onChange={(e) =>
                      setWhTrigger(e.target.value as WebhookRule["triggerType"])
                    }
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
                  >
                    <option value="latency_sla">Latency SLA Breach (ms)</option>
                    <option value="spend_cap">Cumulative Spend Cap ($ USD)</option>
                    <option value="any_anomaly">Any Latency / Cost Anomaly</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Threshold ({whTrigger === "spend_cap" ? "USD $" : "ms"})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={whThreshold}
                    onChange={(e) => setWhThreshold(Number(e.target.value))}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Destination Webhook URL
                  </label>
                  <input
                    type="url"
                    required
                    value={whUrl}
                    onChange={(e) => setWhUrl(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-emerald-300 font-mono"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={isSavingWh}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-400 hover:bg-rose-300 disabled:opacity-50 text-slate-950 font-semibold py-2.5 px-3 text-xs transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    {isSavingWh ? "Saving..." : "Add Rule"}
                  </button>
                  <button
                    type="button"
                    onClick={handleTestWebhook}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold py-2.5 px-3 text-xs transition cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 text-amber-400" />
                    Test Fire
                  </button>
                </div>
              </form>

              <div className="lg:col-span-2 space-y-6">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 overflow-x-auto">
                  <h2 className="text-lg font-semibold text-white mb-4">
                    Active Alert Guardrails ({webhookRules.length})
                  </h2>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-3">Rule</th>
                        <th className="py-2 pr-3">Condition</th>
                        <th className="py-2 pr-3">Threshold</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {webhookRules.map((rule) => (
                        <tr key={rule.id}>
                          <td className="py-3 pr-3 font-semibold text-white">
                            {rule.name}
                          </td>
                          <td className="py-3 pr-3 text-sky-300">{rule.triggerType}</td>
                          <td className="py-3 pr-3 font-mono text-amber-300">
                            {rule.triggerType