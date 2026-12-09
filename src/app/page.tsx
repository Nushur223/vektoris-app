"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BellRing,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  DollarSign,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  Gauge,
  KeyRound,
  Layers,
  Lightbulb,
  Lock,
  Plug,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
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
type ActiveSector =
  | "landing"
  | "stream"
  | "vector"
  | "telemetry"
  | "analytics"
  | "bridge"
  | "vault"
  | "webhooks";
type PlanId =
  | "csv-solo"
  | "ai-pulse"
  | "vector-hub"
  | "metric-stream"
  | "growth-ops"
  | "enterprise-grid";
type SdkLanguage = "typescript" | "python" | "curl";
type AnalysisGoal =
  | "cost_optimization"
  | "sla_bottlenecks"
  | "anomaly_detection"
  | "executive_discovery";
type DataSourceMode = "telemetry" | "external_csv";
type VectorBackend = "Pinecone" | "pgvector" | "Qdrant" | "Weaviate";
type AttributionModel =
  | "W-Shaped Multi-Touch"
  | "Time-Decay"
  | "First-Touch"
  | "Linear";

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

interface VectorSearchHit {
  id: string;
  title: string;
  backend: VectorBackend;
  namespace: string;
  dimensions: number;
  tokens: number;
  content: string;
  embeddingSource: string;
  updatedAt: string;
  similarity: number;
  latencyMs: number;
}

interface StreamTelemetryEvent {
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

interface AttributionResponse {
  totalSpend: number;
  totalArr: number;
  roas: number;
  byChannel: Array<{
    channel: string;
    spend: number;
    arr: number;
    touchpoints: number;
  }>;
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

interface PlanEntitlements {
  id: PlanId;
  name: string;
  audience: string;
  price: string;
  cadence: string;
  tag: string;
  summary: string;
  maxKeys: number;
  canAccessTelemetry: boolean;
  canAccessAnalytics: boolean;
  canAccessVectorHub: boolean;
  canAccessStream: boolean;
  canAccessBridge: boolean;
  canAccessWebhooks: boolean;
  canExportReport: boolean;
  canUseFinopsSim: boolean;
  defaultSector: ActiveSector;
  features: string[];
}

const DEMO_KEY = "vk_live_demo_9912";

const MODEL_META: Record<string, { provider: Provider }> = {
  "gpt-4o": { provider: "OpenAI" },
  "claude-3-5-sonnet": { provider: "Anthropic" },
  "gemini-2.5-flash": { provider: "Google" },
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

const PLANS: PlanEntitlements[] = [
  {
    id: "csv-solo",
    name: "CSV & Data Hygiene",
    audience: "Local shops, freelancers, ops leads",
    price: "$9",
    cadence: "/ month",
    tag: "Separate Data Plan",
    summary:
      "Dedicated spreadsheet & CSV/JSON cleaning, duplicate removal, null imputation, Z-score stats, and clean CSV exports.",
    maxKeys: 1,
    canAccessTelemetry: false,
    canAccessAnalytics: true,
    canAccessVectorHub: false,
    canAccessStream: false,
    canAccessBridge: false,
    canAccessWebhooks: false,
    canExportReport: false,
    canUseFinopsSim: false,
    defaultSector: "analytics",
    features: [
      "5-Stage Data Analytics & CSV/JSON cleaning",
      "Cleaned CSV download + 1 API key",
      "View-only overview of all locked modules",
    ],
  },
  {
    id: "ai-pulse",
    name: "AI Pulse + Bridge",
    audience: "Indie devs, startups, AI apps",
    price: "$19",
    cadence: "/ month",
    tag: "Separate AI & Embed Plan",
    summary:
      "Track OpenAI, Anthropic, and Gemini spend/latency plus embed the Vektoris Logic Bridge into external websites or apps.",
    maxKeys: 3,
    canAccessTelemetry: true,
    canAccessAnalytics: false,
    canAccessVectorHub: false,
    canAccessStream: false,
    canAccessBridge: true,
    canAccessWebhooks: false,
    canExportReport: false,
    canUseFinopsSim: false,
    defaultSector: "telemetry",
    features: [
      "Live LLM Telemetry, P50/P95 & model leaderboard",
      "Embedded Logic Bridge (<script> + window.VektorisBridge)",
      "Up to 3 departmental API keys",
      "View-only overview of Vector Hub, Stream & Alerts",
    ],
  },
  {
    id: "vector-hub",
    name: "Vector Context Hub",
    audience: "RAG builders, knowledge & search teams",
    price: "$24",
    cadence: "/ month",
    tag: "Separate Vector Gateway Plan",
    summary:
      "Unified vector database gateway with real vector embeddings & cosine similarity search across Pinecone, pgvector, Qdrant, and Weaviate.",
    maxKeys: 5,
    canAccessTelemetry: false,
    canAccessAnalytics: false,
    canAccessVectorHub: true,
    canAccessStream: false,
    canAccessBridge: true,
    canAccessWebhooks: false,
    canExportReport: false,
    canUseFinopsSim: false,
    defaultSector: "vector",
    features: [
      "Unified Vector Gateway (Pinecone, pgvector, Qdrant, Weaviate)",
      "Real vector embeddings & cosine similarity search",
      "Embedded Logic Bridge + up to 5 API keys",
      "View-only overview of Stream, Telemetry & Alerts",
    ],
  },
  {
    id: "metric-stream",
    name: "Realtime Metric Stream",
    audience: "B2B SaaS marketing & growth operators",
    price: "$29",
    cadence: "/ month",
    tag: "Usage-Based Pageview & ARR Attribution",
    summary:
      "Event-driven streaming pipeline + real multi-touch attribution engine tying every ad dollar to Closed-Won ARR.",
    maxKeys: 6,
    canAccessTelemetry: false,
    canAccessAnalytics: false,
    canAccessVectorHub: false,
    canAccessStream: true,
    canAccessBridge: true,
    canAccessWebhooks: false,
    canExportReport: false,
    canUseFinopsSim: false,
    defaultSector: "stream",
    features: [
      "Real event-driven Realtime Metric Stream & first-party pixel",
      "True multi-touch attribution (W-Shaped, Time-Decay, First, Linear)",
      "Usage-based monthly pageview volume scaling",
      "Embedded Logic Bridge + up to 6 API keys",
    ],
  },
  {
    id: "growth-ops",
    name: "Growth Ops Bundle",
    audience: "Scaling teams & multi-product orgs",
    price: "$59",
    cadence: "/ month",
    tag: "All Core Engines Bundled",
    summary:
      "Combines Realtime Metric Stream, Vector Context Hub, Live AI Telemetry, 5-Stage Data Analytics, Embedded Bridge, FinOps Simulator & Report MD.",
    maxKeys: 12,
    canAccessTelemetry: true,
    canAccessAnalytics: true,
    canAccessVectorHub: true,
    canAccessStream: true,
    canAccessBridge: true,
    canAccessWebhooks: false,
    canExportReport: true,
    canUseFinopsSim: true,
    defaultSector: "stream",
    features: [
      "Stream + Vector Hub + Telemetry + CSV Studio + Bridge",
      "90-Day FinOps Simulator + Executive Report (.md) export",
      "Up to 12 departmental API keys",
      "View-only overview of Automated SLA Webhooks",
    ],
  },
  {
    id: "enterprise-grid",
    name: "Enterprise Grid",
    audience: "High-volume & multi-department companies",
    price: "$89",
    cadence: "/ month • or Custom Sales",
    tag: "100% Unlocked + Automated Webhooks",
    summary:
      "Every module unlocked with unlimited API keys, automated SLA & spend webhooks, custom pageview tiers, and full persistent telemetry.",
    maxKeys: 999,
    canAccessTelemetry: true,
    canAccessAnalytics: true,
    canAccessVectorHub: true,
    canAccessStream: true,
    canAccessBridge: true,
    canAccessWebhooks: true,
    canExportReport: true,
    canUseFinopsSim: true,
    defaultSector: "webhooks",
    features: [
      "100% of modules unlocked with zero feature locks",
      "Automated SLA & spend cap webhook dispatches",
      "Unlimited departmental API keys & custom pageviews",
      "Full Stream + Vector Hub + Telemetry + CSV + Bridge",
    ],
  },
];

const PLATFORM_CATALOG = [
  {
    module: "Realtime Metric Stream & ARR Attribution",
    sector: "stream" as ActiveSector,
    planBadge: "Realtime Stream ($29) / Growth ($59) / Enterprise ($89)",
    whatItDoes:
      "Real event-driven streaming pipeline (/api/stream + /api/pixel.js) computing multi-touch attribution across customer journeys to tie ad spend to Closed-Won ARR.",
    whoUsesIt:
      "B2B SaaS marketing teams and growth operators eliminating wasted ad spend.",
  },
  {
    module: "Vector Context Hub",
    sector: "vector" as ActiveSector,
    planBadge: "Vector Hub ($24) / Growth ($59) / Enterprise ($89)",
    whatItDoes:
      "Persistent vector database gateway (/api/vector) generating real dense embeddings and computing true cosine similarity search across Pinecone, pgvector, Qdrant, and Weaviate.",
    whoUsesIt:
      "Support teams, internal knowledge portals, legal/compliance RAG pipelines, and docs search.",
  },
  {
    module: "Live LLM Telemetry & FinOps",
    sector: "telemetry" as ActiveSector,
    planBadge: "AI Pulse ($19) / Growth ($59) / Enterprise ($89)",
    whatItDoes:
      "Tracks real USD spend, input/output token counts, P50/P95 tail latency, provider split (OpenAI, Anthropic, Google), and 90-day smart routing savings.",
    whoUsesIt:
      "AI startups, SaaS product teams, and CTOs preventing surprise API bills or slow responses.",
  },
  {
    module: "5-Stage Data & CSV Hygiene",
    sector: "analytics" as ActiveSector,
    planBadge: "CSV Solo ($9) / Growth ($59) / Enterprise ($89)",
    whatItDoes:
      "Ingests real CSV/JSON spreadsheets, removes duplicate rows, median-imputes null values, detects Z-score outliers, computes trend slopes, and exports clean files.",
    whoUsesIt:
      "E-commerce shops, finance ops, analysts, and local businesses cleaning sales/ops exports.",
  },
  {
    module: "Embedded Logic Bridge",
    sector: "bridge" as ActiveSector,
    planBadge: "AI Pulse ($19) / Vector ($24) / Stream ($29) / Bundles",
    whatItDoes:
      "Drop-in <script src=\"/embed/vektoris-bridge.js\"> library exposing window.VektorisBridge to evaluate plan gates and emit telemetry from any external website.",
    whoUsesIt:
      "Web agencies, multi-site businesses, and SaaS apps embedding Vektoris logic into client frontends.",
  },
  {
    module: "Automated SLA & Spend Webhooks",
    sector: "webhooks" as ActiveSector,
    planBadge: "Enterprise Grid ($89 / Custom Sales)",
    whatItDoes:
      "Monitors live telemetry against latency SLA thresholds and cumulative spend caps, firing real HTTP JSON alerts to Slack, Discord, or PagerDuty.",
    whoUsesIt:
      "Production DevOps, SREs, and finance controllers requiring automated incident alerts.",
  },
];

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

  const [currentPlanId, setCurrentPlanId] = useState<PlanId>("csv-solo");
  const [activeSector, setActiveSector] = useState<ActiveSector>("landing");
  const [statusBanner, setStatusBanner] = useState<string>("");

  const [streamEvents, setStreamEvents] = useState<StreamTelemetryEvent[]>([]);
  const [attributionData, setAttributionData] = useState<AttributionResponse>({
    totalSpend: 0,
    totalArr: 0,
    roas: 0,
    byChannel: [],
  });
  const [attributionModel, setAttributionModel] =
    useState<AttributionModel>("W-Shaped Multi-Touch");
  const [monthlyPageviewsK, setMonthlyPageviewsK] = useState<number>(250);
  const [newStreamAccount, setNewStreamAccount] = useState<string>("");
  const [newStreamChannel, setNewStreamChannel] = useState<string>("LinkedIn Ads");
  const [newStreamStage, setNewStreamStage] =
    useState<StreamTelemetryEvent["eventType"]>("closed_won_arr");
  const [newStreamSpend, setNewStreamSpend] = useState<number>(0);
  const [newStreamArr, setNewStreamArr] = useState<number>(0);
  const [isStreamingEvent, setIsStreamingEvent] = useState<boolean>(false);

  const [vectorHits, setVectorHits] = useState<VectorSearchHit[]>([]);
  const [vectorQueryLatencyMs, setVectorQueryLatencyMs] = useState<number>(0);
  const [vectorSearchQuery, setVectorSearchQuery] = useState<string>("");
  const [vectorBackendFilter, setVectorBackendFilter] = useState<string>("ALL");
  const [newDocTitle, setNewDocTitle] = useState<string>("");
  const [newDocBackend, setNewDocBackend] = useState<VectorBackend>("Pinecone");
  const [newDocNamespace, setNewDocNamespace] = useState<string>("enterprise-docs");
  const [newDocContent, setNewDocContent] = useState<string>("");
  const [isIndexingDoc, setIsIndexingDoc] = useState<boolean>(false);

  const [sdkLang, setSdkLang] = useState<SdkLanguage>("typescript");
  const [providerFilter, setProviderFilter] = useState<string>("ALL");
  const [telemetrySearch, setTelemetrySearch] = useState<string>("");
  const [budgetCapUsd, setBudgetCapUsd] = useState<number>(0.25);

  const [dailyVolumeMultiplier, setDailyVolumeMultiplier] = useState<number>(25);
  const [smartRoutingSharePct, setSmartRoutingSharePct] = useState<number>(45);

  const [newKeyLabel, setNewKeyLabel] = useState<string>("Production Inference Key");
  const [newKeyDept, setNewKeyDept] = useState<string>("Engineering");
  const [activeIngestKey, setActiveIngestKey] = useState<string>(DEMO_KEY);
  const [isCreatingKey, setIsCreatingKey] = useState<boolean>(false);

  const [whName, setWhName] = useState<string>("CFO Spend Spike Alert");
  const [whUrl, setWhUrl] = useState<string>("");
  const [whTrigger, setWhTrigger] = useState<WebhookRule["triggerType"]>("latency_sla");
  const [whThreshold, setWhThreshold] = useState<number>(750);
  const [isSavingWh, setIsSavingWh] = useState<boolean>(false);

  const [selectedModel, setSelectedModel] = useState<string>("gpt-4o");
  const [inputTokens, setInputTokens] = useState<number>(2000);
  const [outputTokens, setOutputTokens] = useState<number>(800);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [bridgeCopied, setBridgeCopied] = useState<boolean>(false);
  const [origin, setOrigin] = useState<string>("http://localhost:3000");

  const [bridgeGateRule, setBridgeGateRule] = useState<
    "telemetry" | "csvCleaner" | "logicBridge" | "webhooks"
  >("logicBridge");
  const [bridgeContextLabel, setBridgeContextLabel] = useState<string>(
    "checkout_copilot_widget"
  );
  const [bridgeEvalOutput, setBridgeEvalOutput] = useState<string>(
    'Click "Evaluate Bridge Gate" to test live plan-based logic.'
  );
  const [bridgeSendingEvent, setBridgeSendingEvent] = useState<boolean>(false);

  const [analysisGoal, setAnalysisGoal] = useState<AnalysisGoal>("cost_optimization");
  const [dataSourceMode, setDataSourceMode] = useState<DataSourceMode>("telemetry");
  const [externalRecords, setExternalRecords] = useState<RawRecord[]>([]);
  const [externalDatasetName, setExternalDatasetName] = useState<string>(
    "No external CSV uploaded yet"
  );
  const [applyCleaning, setApplyCleaning] = useState<boolean>(true);
  const [selectedMetricCol, setSelectedMetricCol] = useState<string>("");
  const [selectedGroupCol, setSelectedGroupCol] = useState<string>("");

  const activePlan = useMemo(
    () => PLANS.find((p) => p.id === currentPlanId) ?? PLANS[0],
    [currentPlanId]
  );

  const isSectorLocked = useMemo(() => {
    if (activeSector === "stream" && !activePlan.canAccessStream) return true;
    if (activeSector === "vector" && !activePlan.canAccessVectorHub) return true;
    if (activeSector === "telemetry" && !activePlan.canAccessTelemetry) return true;
    if (activeSector === "analytics" && !activePlan.canAccessAnalytics) return true;
    if (activeSector === "bridge" && !activePlan.canAccessBridge) return true;
    if (activeSector === "webhooks" && !activePlan.canAccessWebhooks) return true;
    return false;
  }, [activeSector, activePlan]);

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
      if (Array.isArray(data.logs)) setLogs(data.logs);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const loadKeys = useCallback(async () => {
    try {
      const res = await fetch("/api/keys", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.keys)) setApiKeys(data.keys);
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

  const loadStream = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/stream?model=${encodeURIComponent(attributionModel)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.events)) setStreamEvents(data.events);
      if (data.attribution) setAttributionData(data.attribution);
    } catch {
      // Ignore transient network errors
    }
  }, [attributionModel]);

  const loadVectors = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/vector?q=${encodeURIComponent(
          vectorSearchQuery
        )}&backend=${encodeURIComponent(vectorBackendFilter)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.results)) setVectorHits(data.results);
      if (typeof data.queryLatencyMs === "number") {
        setVectorQueryLatencyMs(data.queryLatencyMs);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [vectorSearchQuery, vectorBackendFilter]);

  useEffect(() => {
    loadLogs();
    loadKeys();
    loadWebhooks();
    loadStream();
    loadVectors();
    const interval = setInterval(() => {
      loadLogs();
      loadKeys();
      loadWebhooks();
      loadStream();
    }, 3000);
    return () => clearInterval(interval);
  }, [loadLogs, loadKeys, loadWebhooks, loadStream, loadVectors]);

  useEffect(() => {
    loadVectors();
  }, [loadVectors]);

  useEffect(() => {
    loadStream();
  }, [loadStream]);

  function handleSelectPlan(planId: PlanId, navigateToDefault = true) {
    const chosen = PLANS.find((p) => p.id === planId) ?? PLANS[0];
    setCurrentPlanId(chosen.id);
    setStatusBanner("");
    if (typeof window !== "undefined") {
      const w = window as unknown as {
        VektorisBridge?: { setPlan?: (p: string) => void };
      };
      w.VektorisBridge?.setPlan?.(chosen.id);
    }
    if (navigateToDefault) {
      setActiveSector(chosen.defaultSector);
    }
  }

  function handleNavigateSector(sector: ActiveSector) {
    setStatusBanner("");
    setActiveSector(sector);
  }

  const estimatedUsageMonthlyUsd = useMemo(() => {
    if (monthlyPageviewsK <= 100) return 29;
    if (monthlyPageviewsK <= 500) return 79;
    if (monthlyPageviewsK <= 1500) return 189;
    return 450;
  }, [monthlyPageviewsK]);

  async function handleEmitStreamEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlan.canAccessStream) return;
    setIsStreamingEvent(true);
    try {
      await fetch("/api/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account: newStreamAccount.trim() || "Direct Account",
          channel: newStreamChannel,
          eventType: newStreamStage,
          adSpendUsd: Math.max(0, Number(newStreamSpend) || 0),
          closedWonArrUsd: Math.max(0, Number(newStreamArr) || 0),
          sourceConnector: "Live API Ingestion",
        }),
      });
      setNewStreamAccount("");
      setNewStreamSpend(0);
      setNewStreamArr(0);
      await loadStream();
    } finally {
      setIsStreamingEvent(false);
    }
  }

  async function handleIndexVectorDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlan.canAccessVectorHub) return;
    if (!newDocTitle.trim() || !newDocContent.trim()) return;
    setIsIndexingDoc(true);
    try {
      await fetch("/api/vector", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newDocTitle.trim(),
          backend: newDocBackend,
          namespace: newDocNamespace.trim() || "enterprise-docs",
          content: newDocContent.trim(),
        }),
      });
      setNewDocTitle("");
      setNewDocContent("");
      await loadVectors();
    } finally {
      setIsIndexingDoc(false);
    }
  }

  function handleEvaluateBridgeGate() {
    if (!activePlan.canAccessBridge || typeof window === "undefined") return;
    const w = window as unknown as {
      VektorisBridge?: {
        setPlan?: (p: string) => void;
        evaluateGate?: (
          rule: string,
          ctx: Record<string, unknown>
        ) => Record<string, unknown>;
      };
    };
    w.VektorisBridge?.setPlan?.(currentPlanId);
    const result = w.VektorisBridge?.evaluateGate?.(bridgeGateRule, {
      surface: bridgeContextLabel,
      timestamp: new Date().toISOString(),
    }) ?? {
      allowed: false,
      plan: currentPlanId,
      rule: bridgeGateRule,
      reason: "Bridge script initializing",
    };
    setBridgeEvalOutput(JSON.stringify(result, null, 2));
  }

  async function handleBridgeEmitEvent() {
    if (!activePlan.canAccessBridge || typeof window === "undefined") return;
    setBridgeSendingEvent(true);
    try {
      const t0 = performance.now();
      const w = window as unknown as {
        VektorisBridge?: {
          setPlan?: (p: string) => void;
          trackEvent?: (payload: Record<string, unknown>) => Promise<unknown>;
        };
      };
      w.VektorisBridge?.setPlan?.(currentPlanId);
      const res = await w.VektorisBridge?.trackEvent?.({
        provider: "OpenAI",
        model: "gpt-4o",
        inputTokens: 900,
        outputTokens: 350,
        latencyMs: Math.max(1, Math.round(performance.now() - t0)),
      });
      setBridgeEvalOutput(JSON.stringify(res, null, 2));
      await loadLogs();
    } finally {
      setBridgeSendingEvent(false);
    }
  }

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault();
    if (apiKeys.length >= activePlan.maxKeys) {
      setStatusBanner(
        `${activePlan.name} includes up to ${activePlan.maxKeys} API key(s). Upgrade your plan to mint additional production keys.`
      );
      return;
    }
    setStatusBanner("");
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
    if (!activePlan.canAccessWebhooks || !whUrl.trim()) return;
    setIsSavingWh(true);
    try {
      const res = await fetch("/api/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          name: whName,
          targetUrl: whUrl.trim(),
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
    if (!activePlan.canAccessWebhooks) return;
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
    if (!activePlan.canAccessWebhooks) return;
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
        : 0;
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
        "No live records ingested yet. Upload a CSV/JSON file or send live telemetry events to compute factual statistics.",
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
          : `Data Hygiene Warning: ${cleaningReport.duplicatesRemoved} duplicate row(s) and ${cleaningReport.missingFilled} missing value(s) remain uncleaned (${cleaningReport.qualityScoreBefore}% health).`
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

    return insights;
  }, [
    preparedDataset.length,
    groupedChartData,
    columnModels,
    activeMetricCol,
    cleaningReport,
    applyCleaning,
  ]);

  const filteredLogs = useMemo(() => {
    const query = telemetrySearch.trim().toLowerCase();
    return logs.filter((item) => {
      const matchesProvider =
        providerFilter === "ALL" || item.provider === providerFilter;
      const matchesQuery =
        !query ||
        item.model.toLowerCase().includes(query) ||
        item.provider.toLowerCase().includes(query) ||
        item.time.toLowerCase().includes(query);
      return matchesProvider && matchesQuery;
    });
  }, [logs, providerFilter, telemetrySearch]);

  const modelLeaderboard = useMemo(() => {
    const map = new Map<
      string,
      {
        model: string;
        provider: Provider;
        calls: number;
        totalTokens: number;
        totalCostUsd: number;
        totalLatencyMs: number;
      }
    >();

    for (const item of filteredLogs) {
      const cur = map.get(item.model) ?? {
        model: item.model,
        provider: item.provider,
        calls: 0,
        totalTokens: 0,
        totalCostUsd: 0,
        totalLatencyMs: 0,
      };
      cur.calls += 1;
      cur.totalTokens += item.inputTokens + item.outputTokens;
      cur.totalCostUsd += item.costUsd;
      cur.totalLatencyMs += item.latencyMs;
      map.set(item.model, cur);
    }

    return Array.from(map.values())
      .map((entry) => ({
        ...entry,
        avgLatencyMs: Math.round(entry.totalLatencyMs / Math.max(1, entry.calls)),
        costPer1k:
          entry.totalTokens > 0
            ? (entry.totalCostUsd / entry.totalTokens) * 1000
            : 0,
      }))
      .sort((a, b) => b.totalCostUsd - a.totalCostUsd);
  }, [filteredLogs]);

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
    const avgCostPerCall =
      filteredLogs.length > 0 ? totalSpend / filteredLogs.length : 0;
    const avgTokensPerCall =
      filteredLogs.length > 0 ? Math.round(totalTokens / filteredLogs.length) : 0;

    return {
      totalSpend,
      totalTokens,
      avgLatency,
      p50Latency,
      p95Latency,
      costPer1kTokens,
      avgCostPerCall,
      avgTokensPerCall,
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

  const embeddedBridgeSnippet = `<script src="${origin}/api/pixel.js"></script>
<script
  src="${origin}/embed/vektoris-bridge.js"
  data-plan="${currentPlanId}"
  data-key="${activeIngestKey}"
  data-endpoint="${origin}"
></script>
<script>
  window.VektorisPixel.track({ account: "Acme Corp", eventType: "signup" });
  const gate = window.VektorisBridge.evaluateGate("logicBridge", { feature: "ai_widget" });
  if (gate.allowed) {
    window.VektorisBridge.trackEvent({
      provider: "OpenAI",
      model: "gpt-4o",
      inputTokens: 800,
      outputTokens: 300,
      latencyMs: 490,
    });
  }
</script>`;

  async function handleCopySnippet() {
    await navigator.clipboard.writeText(activeSdkCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleCopyBridgeSnippet() {
    await navigator.clipboard.writeText(embeddedBridgeSnippet);
    setBridgeCopied(true);
    setTimeout(() => setBridgeCopied(false), 2000);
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
    if (!activePlan.canAccessAnalytics) return;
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
    if (!activePlan.canExportReport) {
      setStatusBanner(
        `Read-Only View Notice: Executive Report (.md) export is unlocked on Growth Ops ($59/mo) and Enterprise Grid ($89/mo).`
      );
      return;
    }
    const goalInfo = GOAL_META[analysisGoal];
    const lines = [
      `# VEKTORIS LIVE DATA & ATTRIBUTION REPORT`,
      `Generated: ${new Date().toISOString()}`,
      `Plan Tier: ${activePlan.name} (${activePlan.price} ${activePlan.cadence})`,
      `Dataset Source: ${
        dataSourceMode === "external_csv" ? externalDatasetName : "Live /api/telemetry Stream"
      }`,
      ``,
      `## 1. Defined Goal`,
      `- Objective: ${goalInfo.title}`,
      `- Core Question: ${goalInfo.question}`,
      ``,
      `## 2. Live Stream & Attribution Summary (${attributionModel})`,
      `- Total Recorded Ad Spend: $${attributionData.totalSpend.toFixed(2)}`,
      `- Total Closed-Won Attributed ARR: $${attributionData.totalArr.toFixed(2)}`,
      `- Verified Pipeline ROAS: ${attributionData.roas.toFixed(2)}x`,
      ``,
      `## 3. Data Collection & Cleaning Summary`,
      `- Raw Records Collected: ${cleaningReport.originalCount}`,
      `- Clean Records Modeled: ${cleaningReport.cleanedCount}`,
      `- Duplicates Removed: ${cleaningReport.duplicatesRemoved}`,
      `- Missing Values Imputed: ${cleaningReport.missingFilled}`,
      `- Integrity Score: ${cleaningReport.qualityScoreBefore}% -> ${cleaningReport.qualityScoreAfter}%`,
      ``,
      `## 4. Statistical Modeling Summary`,
      ...columnModels.map(
        (m) =>
          `- **${m.column}**: Mean=${m.mean.toFixed(4)}, Median=${m.median.toFixed(
            4
          )}, StdDev=${m.stdDev.toFixed(4)}, Range=[${m.min}..${m.max}], Outliers=${
            m.outlierCount
          }`
      ),
      ``,
      `## 5. Executive Insights`,
      ...executiveInsights.map((ins) => `- ${ins}`),
    ];

    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vektoris-live-report-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportCleanedCsv() {
    if (preparedDataset.length === 0) return;
    const headers = Object.keys(preparedDataset[0]);
    const escapeCsv = (val: unknown) => {
      const str = val === null || val === undefined ? "" : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = [
      headers.map(escapeCsv).join(","),
      ...preparedDataset.map((row) =>
        headers.map((h) => escapeCsv(row[h])).join(",")
      ),
    ];
    const blob = new Blob([rows.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vektoris-cleaned-dataset-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleLogCall(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlan.canAccessTelemetry) return;
    setIsSending(true);
    try {
      const meta = MODEL_META[selectedModel] ?? {
        provider: "OpenAI" as Provider,
      };
      const t0 = performance.now();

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
          latencyMs: Math.max(1, Math.round(performance.now() - t0)),
        }),
      });

      await loadLogs();
      await loadWebhooks();
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 text-slate-100 p-6 md:p-10">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="animate-aurora absolute -top-40 -left-32 h-96 w-96 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="animate-aurora absolute top-1/3 -right-32 h-96 w-96 rounded-full bg-cyan-500/15 blur-3xl" />
        <div className="animate-aurora absolute -bottom-32 left-1/3 h-96 w-96 rounded-full bg-purple-500/15 blur-3xl" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto space-y-8">
        <header className="animate-enter flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-800/90 pb-6">
          <div>
            <div className="inline-flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-medium">
                <Sparkles className="w-3.5 h-3.5" />
                VEKTORIS • LIVE PERSISTENT TELEMETRY, VECTOR GATEWAY &amp; ARR ATTRIBUTION
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/15 border border-purple-500/35 text-purple-300 text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Active Plan: {activePlan.name} ({activePlan.price}
                {activePlan.cadence})
              </span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white">
              Vektoris Live Enterprise Intelligence OS
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              100% live persistent endpoints—zero simulated numbers. Every vector embedding,
              cosine similarity score, ARR attribution weight, and telemetry event is
              computed from real ingested records.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex flex-wrap rounded-xl bg-slate-900/90 backdrop-blur border border-slate-800 p-1">
              <button
                type="button"
                onClick={() => handleNavigateSector("landing")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeSector === "landing"
                    ? "bg-purple-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                Overview &amp; Plans
              </button>
              <button
                type="button"
                onClick={() => handleNavigateSector("stream")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeSector === "stream"
                    ? "bg-teal-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {activePlan.canAccessStream ? (
                  <Radio className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                )}
                Metric Stream ({streamEvents.length})
              </button>
              <button
                type="button"
                onClick={() => handleNavigateSector("vector")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeSector === "vector"
                    ? "bg-cyan-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {activePlan.canAccessVectorHub ? (
                  <Server className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                )}
                Vector Hub ({vectorHits.length})
              </button>
              <button
                type="button"
                onClick={() => handleNavigateSector("analytics")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeSector === "analytics"
                    ? "bg-sky-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {activePlan.canAccessAnalytics ? (
                  <BarChart3 className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                )}
                Data Analytics
              </button>
              <button
                type="button"
                onClick={() => handleNavigateSector("telemetry")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeSector === "telemetry"
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {activePlan.canAccessTelemetry ? (
                  <Activity className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                )}
                Live Telemetry ({logs.length})
              </button>
              <button
                type="button"
                onClick={() => handleNavigateSector("bridge")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeSector === "bridge"
                    ? "bg-indigo-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {activePlan.canAccessBridge ? (
                  <Plug className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                )}
                Logic Bridge
              </button>
              <button
                type="button"
                onClick={() => handleNavigateSector("vault")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeSector === "vault"
                    ? "bg-amber-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                Keys ({apiKeys.length}/
                {activePlan.maxKeys === 999 ? "∞" : activePlan.maxKeys})
              </button>
              <button
                type="button"
                onClick={() => handleNavigateSector("webhooks")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeSector === "webhooks"
                    ? "bg-rose-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {activePlan.canAccessWebhooks ? (
                  <BellRing className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                )}
                Alerts ({webhookEvents.length})
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportCleanedCsv}
              className="inline-flex items-center gap-1.5 text-xs text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700 px-3.5 py-2.5 rounded-xl transition cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={handleExportExecutiveReport}
              className={`inline-flex items-center gap-1.5 text-xs border px-3.5 py-2.5 rounded-xl transition cursor-pointer ${
                activePlan.canExportReport
                  ? "text-slate-200 bg-slate-900 hover:bg-slate-800 border-slate-700"
                  : "text-amber-200 bg-slate-900/80 border-amber-500/40"
              }`}
            >
              {activePlan.canExportReport ? (
                <Download className="w-3.5 h-3.5 text-sky-400" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-amber-400" />
              )}
              Report MD
            </button>

            <button
              type="button"
              onClick={() => {
                loadLogs();
                loadKeys();
                loadWebhooks();
                loadStream();
                loadVectors();
              }}
              className="inline-flex items-center gap-1.5 text-xs text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700 px-3.5 py-2.5 rounded-xl transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
              Sync Live
            </button>
          </div>
        </header>

        {isSectorLocked && (
          <div className="animate-enter flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl bg-amber-500/10 border border-amber-500/40 px-4 py-3.5 text-xs text-amber-100">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>Locked Segment Overview (Read-Only):</strong> You are viewing
                the live persistent dashboard of{" "}
                <strong className="uppercase">{activeSector}</strong> on your{" "}
                <strong>{activePlan.name}</strong> plan. Write controls stay locked until
                upgraded.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleSelectPlan("growth-ops", false)}
                className="rounded-lg bg-slate-900 hover:bg-slate-800 border border-amber-400/50 text-amber-200 font-semibold px-3 py-1.5 text-xs transition cursor-pointer"
              >
                Growth Ops ($59/mo)
              </button>
              <button
                type="button"
                onClick={() => handleSelectPlan("enterprise-grid", false)}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold px-3 py-1.5 text-xs transition cursor-pointer"
              >
                Unlock Everything ($89/mo)
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {statusBanner && (
          <div className="animate-enter flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl bg-sky-500/10 border border-sky-500/40 px-4 py-3 text-xs text-sky-100">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-sky-400 shrink-0" />
              <span>{statusBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => handleSelectPlan("enterprise-grid", false)}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold px-3 py-1.5 text-xs transition cursor-pointer"
            >
              Activate Enterprise Grid
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {activeSector === "landing" ? (
          <div className="animate-enter space-y-10">
            <section className="card-luxury bg-slate-900/90 backdrop-blur border border-slate-800 rounded-3xl p-6 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-4">
                <span className="inline-block text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Live Production Infrastructure • Zero Fake Data
                </span>
                <h2 className="text-3xl md:text-4xl font-bold text-white leading-tight">
                  Realtime Metric Stream, Multi-Touch ARR Attribution, Vector Gateway &amp;
                  AI Ops.
                </h2>
                <p className="text-sm md:text-base text-slate-300 leading-relaxed">
                  Every chart, cosine similarity score, multi-touch ARR calculation, and
                  telemetry log in Vektoris is backed by real server endpoints (
                  <code className="text-teal-300">/api/stream</code>,{" "}
                  <code className="text-cyan-300">/api/vector</code>,{" "}
                  <code className="text-emerald-300">/api/telemetry</code>,{" "}
                  <code className="text-indigo-300">/api/pixel.js</code>) with persistent
                  storage. Inspect any locked module live before choosing a plan.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => handleNavigateSector("stream")}
                    className="btn-shimmer inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-400 via-emerald-400 to-cyan-400 text-slate-950 font-semibold px-5 py-3 text-xs sm:text-sm transition cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    Open Metric Stream &amp; Attribution
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigateSector("vector")}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-cyan-300 font-semibold px-5 py-3 text-xs sm:text-sm transition cursor-pointer"
                  >
                    <Server className="w-4 h-4" />
                    Open Vector Context Hub
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPlan("enterprise-grid", true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-white font-semibold px-5 py-3 text-xs sm:text-sm transition cursor-pointer"
                  >
                    Unlock All Modules
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 bg-slate-950/90 border border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-purple-300">
                    LIVE DATABASE TELEMETRY COUNTS
                  </span>
                  <span className="text-xs font-mono text-emerald-400">
                    {activePlan.name}
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                    <span className="text-slate-300">Live Stream Events Stored</span>
                    <span className="font-mono text-teal-300 font-semibold">
                      {streamEvents.length} events
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                    <span className="text-slate-300">Indexed Vector Chunks</span>
                    <span className="font-mono text-cyan-300 font-semibold">
                      {vectorHits.length} vectors
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                    <span className="text-slate-300">Ingested LLM Telemetry Calls</span>
                    <span className="font-mono text-emerald-400 font-semibold">
                      {logs.length} requests
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                    <span className="text-slate-300">Active API Keys</span>
                    <span className="font-mono text-amber-300 font-semibold">
                      {apiKeys.length} keys
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span className="text-slate-300">Dispatched Webhook Alerts</span>
                    <span className="font-mono text-rose-300 font-semibold">
                      {webhookEvents.length} alerts
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section className="space-y-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">
                  Everything We Do — Full System Architecture
                </span>
                <h2 className="text-2xl font-bold text-white">
                  All 6 Vektoris Modules Explained in Detail
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {PLATFORM_CATALOG.map((item) => (
                  <div
                    key={item.module}
                    className="card-luxury bg-slate-900/90 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2.5">
                      <span className="inline-block text-[11px] font-mono text-purple-300 bg-purple-500/10 border border-purple-500/25 px-2.5 py-0.5 rounded-full">
                        {item.planBadge}
                      </span>
                      <h3 className="text-lg font-bold text-white">{item.module}</h3>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {item.whatItDoes}
                      </p>
                      <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
                        <strong className="text-slate-200">Best for:</strong>{" "}
                        {item.whoUsesIt}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleNavigateSector(item.sector)}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-cyan-300 font-semibold py-2 px-3 text-xs transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Open Live Workspace
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Separate &amp; Super-Reasonable Plans
                </span>
                <h2 className="text-2xl font-bold text-white">
                  6 Modular Plans — Separate Engines or Complete Bundles
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {PLANS.map((plan) => {
                  const isCurrent = plan.id === currentPlanId;
                  return (
                    <div
                      key={plan.id}
                      className={`card-luxury bg-slate-900/90 rounded-2xl p-6 border flex flex-col justify-between space-y-5 ${
                        isCurrent
                          ? "border-emerald-500 ring-1 ring-emerald-500/40"
                          : "border-slate-800"
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold text-purple-300 bg-purple-500/10 border border-purple-500/25 px-2.5 py-0.5 rounded-full">
                            {plan.tag}
                          </span>
                          {isCurrent && (
                            <span className="text-[10px] font-mono text-emerald-400">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <h3 className="text-lg font-bold text-white">{plan.name}</h3>
                        <p className="text-[11px] text-sky-300">{plan.audience}</p>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-3xl font-bold text-white font-mono">
                            {plan.price}
                          </span>
                          <span className="text-xs text-slate-400">{plan.cadence}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          {plan.summary}
                        </p>

                        <ul className="space-y-1.5 pt-2.5 border-t border-slate-800/80">
                          {plan.features.map((feat) => {
                            const isViewOnlyLine = feat.startsWith("View-only");
                            return (
                              <li
                                key={feat}
                                className={`text-xs flex items-start gap-2 ${
                                  isViewOnlyLine ? "text-amber-300/90" : "text-slate-200"
                                }`}
                              >
                                {isViewOnlyLine ? (
                                  <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                )}
                                <span>{feat}</span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSelectPlan(plan.id, true)}
                        className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-4 text-xs font-semibold transition cursor-pointer ${
                          isCurrent
                            ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950"
                            : "bg-slate-950 hover:bg-slate-800 border border-slate-700 text-white"
                        }`}
                      >
                        {isCurrent ? "Open Active Workspace" : `Activate ${plan.name}`}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        ) : activeSector === "stream" ? (
          <div className="animate-enter space-y-6">
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="card-luxury bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <span className="text-xs text-slate-400">
                  Attributed Closed-Won ARR (Live)
                </span>
                <p className="text-2xl font-bold text-emerald-400 mt-1.5 font-mono">
                  ${attributionData.totalArr.toLocaleString()}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Model: {attributionModel}
                </p>
              </div>
              <div className="card-luxury bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <span className="text-xs text-slate-400">Recorded Ad Spend (Live)</span>
                <p className="text-2xl font-bold text-white mt-1.5 font-mono">
                  ${attributionData.totalSpend.toLocaleString()}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Across {streamEvents.length} ingested touchpoints
                </p>
              </div>
              <div className="card-luxury bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <span className="text-xs text-slate-400">Verified Pipeline ROAS</span>
                <p className="text-2xl font-bold text-teal-300 mt-1.5 font-mono">
                  {attributionData.roas.toFixed(2)}x
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Computed from account journey touchpoints
                </p>
              </div>
              <div className="card-luxury bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <span className="text-xs text-slate-400">
                  Pageview Volume Tier ({monthlyPageviewsK}K/mo)
                </span>
                <p className="text-2xl font-bold text-purple-300 mt-1.5 font-mono">
                  {monthlyPageviewsK > 1500
                    ? "Enterprise Sales"
                    : `$${estimatedUsageMonthlyUsd}/mo`}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Usage-based monthly pageview pricing
                </p>
              </div>
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="relative bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                {!activePlan.canAccessStream && (
                  <div className="absolute inset-0 z-20 rounded-2xl bg-slate-950/80 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center space-y-3">
                    <Lock className="w-6 h-6 text-amber-400" />
                    <h3 className="text-sm font-bold text-white">
                      Stream Ingestion Controls Locked
                    </h3>
                    <p className="text-xs text-slate-300">
                      Inspect the live ARR attribution charts and event feed on the
                      right. Upgrade to Realtime Metric Stream ($29/mo) to ingest live
                      events and switch attribution models.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleSelectPlan("metric-stream", false)}
                      className="rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 font-semibold px-4 py-2 text-xs transition cursor-pointer"
                    >
                      Unlock Realtime Stream ($29/mo)
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-white">
                    Stream &amp; Attribution Controls
                  </h2>
                  <Radio className="w-4 h-4 text-teal-400" />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Multi-Touch Attribution Model
                  </label>
                  <select
                    disabled={!activePlan.canAccessStream}
                    value={attributionModel}
                    onChange={(e) =>
                      setAttributionModel(e.target.value as AttributionModel)
                    }
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-50"
                  >
                    <option value="W-Shaped Multi-Touch">W-Shaped Multi-Touch</option>
                    <option value="Time-Decay">Time-Decay</option>
                    <option value="First-Touch">First-Touch</option>
                    <option value="Linear">Linear</option>
                  </select>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Monthly Pageview Volume</span>
                    <span className="font-mono text-teal-300">
                      {monthlyPageviewsK.toLocaleString()}K / mo
                    </span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="2000"
                    step="50"
                    disabled={!activePlan.canAccessStream}
                    value={monthlyPageviewsK}
                    onChange={(e) => setMonthlyPageviewsK(Number(e.target.value))}
                    className="w-full accent-teal-400 cursor-pointer disabled:opacity-50"
                  />
                </div>

                <form
                  onSubmit={handleEmitStreamEvent}
                  className="space-y-3 pt-2 border-t border-slate-800"
                >
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      B2B Account Name (Journey Key)
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Acme Cloud Inc."
                      disabled={!activePlan.canAccessStream}
                      value={newStreamAccount}
                      onChange={(e) => setNewStreamAccount(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-50"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Ad Channel
                      </label>
                      <select
                        disabled={!activePlan.canAccessStream}
                        value={newStreamChannel}
                        onChange={(e) => setNewStreamChannel(e.target.value)}
                        className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-50"
                      >
                        <option value="LinkedIn Ads">LinkedIn Ads</option>
                        <option value="Google Search">Google Search</option>
                        <option value="Meta Retargeting">Meta Retargeting</option>
                        <option value="Organic / Direct">Organic / Direct</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Funnel Stage
                      </label>
                      <select
                        disabled={!activePlan.canAccessStream}
                        value={newStreamStage}
                        onChange={(e) =>
                          setNewStreamStage(
                            e.target.value as StreamTelemetryEvent["eventType"]
                          )
                        }
                        className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-50"
                      >
                        <option value="pageview">pageview</option>
                        <option value="signup">signup</option>
                        <option value="demo_booked">demo_booked</option>
                        <option value="closed_won_arr">closed_won_arr</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Ad Spend ($)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={!activePlan.canAccessStream}
                        value={newStreamSpend}
                        onChange={(e) => setNewStreamSpend(Number(e.target.value))}
                        className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Closed-Won ARR ($)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        disabled={!activePlan.canAccessStream}
                        value={newStreamArr}
                        onChange={(e) => setNewStreamArr(Number(e.target.value))}
                        className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-50"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={!activePlan.canAccessStream || isStreamingEvent}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-400 hover:bg-teal-300 disabled:opacity-40 text-slate-950 font-semibold py-2.5 px-4 text-xs transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    {isStreamingEvent ? "Persisting..." : "Ingest Live Stream Event"}
                  </button>
                </form>
              </div>

              <div className="lg:col-span-2 space-y-6">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-semibold text-white">
                      Verified Ad Spend vs. Multi-Touch Attributed ARR
                    </h2>
                    <span className="text-xs font-mono text-teal-300">
                      Endpoint: POST /api/stream
                    </span>
                  </div>
                  {attributionData.byChannel.length === 0 ? (
                    <div className="h-48 flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl p-6 text-center">
                      No stream events recorded yet. Ingest touchpoints via the form on
                      the left or embed{" "}
                      <code className="text-teal-300 mx-1">{origin}/api/pixel.js</code>{" "}
                      on your site to see live multi-touch ARR attribution.
                    </div>
                  ) : (
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={attributionData.byChannel}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis dataKey="channel" stroke="#94a3b8" fontSize={12} />
                          <YAxis stroke="#94a3b8" fontSize={12} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "#0f172a",
                              borderColor: "#334155",
                              borderRadius: "12px",
                            }}
                          />
                          <Bar
                            dataKey="spend"
                            name="Ad Spend ($)"
                            fill="#f43f5e"
                            radius={[6, 6, 0, 0]}
                          />
                          <Bar
                            dataKey="arr"
                            name="Attributed ARR ($)"
                            fill="#2dd4bf"
                            radius={[6, 6, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 overflow-x-auto">
                  <h2 className="text-base font-semibold text-white mb-3">
                    Persistent Stream Event Ledger ({streamEvents.length})
                  </h2>
                  {streamEvents.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      Zero stream events recorded yet.
                    </p>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2 pr-3">Timestamp</th>
                          <th className="py-2 pr-3">Account</th>
                          <th className="py-2 pr-3">Channel</th>
                          <th className="py-2 pr-3">Stage</th>
                          <th className="py-2 pr-3">Ad Spend</th>
                          <th className="py-2 pr-3">Closed ARR</th>
                          <th className="py-2">Source</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {streamEvents.map((ev) => (
                          <tr key={ev.id}>
                            <td className="py-2.5 pr-3 text-slate-400">
                              {new Date(ev.timestamp).toLocaleTimeString()}
                            </td>
                            <td className="py-2.5 pr-3 font-semibold text-white">
                              {ev.account}
                            </td>
                            <td className="py-2.5 pr-3 text-sky-300">{ev.channel}</td>
                            <td className="py-2.5 pr-3 font-mono text-teal-300">
                              {ev.eventType}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-rose-300">
                              ${ev.adSpendUsd.toLocaleString()}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-emerald-400">
                              ${ev.closedWonArrUsd.toLocaleString()}
                            </td>
                            <td className="py-2.5 text-slate-400">{ev.sourceConnector}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </section>
          </div>
        ) : activeSector === "vector" ? (
          <div className="animate-enter space-y-6">
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form
                onSubmit={handleIndexVectorDoc}
                className="relative bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
              >
                {!activePlan.canAccessVectorHub && (
                  <div className="absolute inset-0 z-20 rounded-2xl bg-slate-950/80 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center space-y-3">
                    <Lock className="w-6 h-6 text-amber-400" />
                    <h3 className="text-sm font-bold text-white">
                      Vector Indexing Locked
                    </h3>
                    <p className="text-xs text-slate-300">
                      Inspect the live vector search overview on the right. Activate
                      Vector Context Hub ($24/mo) to embed and index new enterprise
                      documents.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleSelectPlan("vector-hub", false)}
                      className="rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold px-4 py-2 text-xs transition cursor-pointer"
                    >
                      Unlock Vector Hub ($24/mo)
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-white">
                    Index Enterprise Document
                  </h2>
                  <BookOpen className="w-4 h-4 text-cyan-400" />
                </div>
                <p className="text-xs text-slate-400">
                  Generates real dense vector embeddings on the server and stores them
                  persistently for cosine similarity retrieval.
                </p>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Document Title
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Enterprise Security & SLA Policy"
                    disabled={!activePlan.canAccessVectorHub}
                    value={newDocTitle}
                    onChange={(e) => setNewDocTitle(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-50"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Target Backend
                    </label>
                    <select
                      disabled={!activePlan.canAccessVectorHub}
                      value={newDocBackend}
                      onChange={(e) =>
                        setNewDocBackend(e.target.value as VectorBackend)
                      }
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-50"
                    >
                      <option value="Pinecone">Pinecone</option>
                      <option value="pgvector">pgvector</option>
                      <option value="Qdrant">Qdrant</option>
                      <option value="Weaviate">Weaviate</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Namespace
                    </label>
                    <input
                      type="text"
                      disabled={!activePlan.canAccessVectorHub}
                      value={newDocNamespace}
                      onChange={(e) => setNewDocNamespace(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-50"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Document Chunk Content
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Paste real policy, runbook, or product documentation text..."
                    disabled={!activePlan.canAccessVectorHub}
                    value={newDocContent}
                    onChange={(e) => setNewDocContent(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-50"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!activePlan.canAccessVectorHub || isIndexingDoc}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 font-semibold py-2.5 px-4 text-xs transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {isIndexingDoc ? "Generating Embedding..." : "Embed & Index Document"}
                </button>
              </form>

              <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-white">
                      Live Vector Cosine Similarity Search ({vectorHits.length} stored)
                    </h2>
                    <p className="text-xs text-slate-400">
                      Measured server execution latency:{" "}
                      <span className="font-mono text-amber-300">
                        {vectorQueryLatencyMs} ms
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(["ALL", "Pinecone", "pgvector", "Qdrant", "Weaviate"] as const).map(
                      (backend) => (
                        <button
                          key={backend}
                          type="button"
                          onClick={() => setVectorBackendFilter(backend)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition cursor-pointer ${
                            vectorBackendFilter === backend
                              ? "bg-cyan-500/20 border-cyan-400 text-cyan-200"
                              : "bg-slate-950 border-slate-800 text-slate-400"
                          }`}
                        >
                          {backend}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-cyan-400 absolute left-3.5 top-3 pointer-events-none" />
                  <input
                    type="text"
                    value={vectorSearchQuery}
                    onChange={(e) => setVectorSearchQuery(e.target.value)}
                    placeholder="Type a semantic search query to compute live cosine similarity..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs sm:text-sm text-white placeholder:text-slate-500"
                  />
                </div>

                {vectorHits.length === 0 ? (
                  <div className="border border-dashed border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
                    No documents indexed yet. Index your first document on the left (or{" "}
                    <code className="text-cyan-300">POST /api/vector</code>) to generate
                    real embeddings and run cosine similarity searches.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {vectorHits.map((hit) => (
                      <div
                        key={hit.id}
                        className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white">
                              {hit.title}
                            </span>
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                              {hit.backend}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              ns: {hit.namespace}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 text-xs font-mono">
                            <span className="text-emerald-400">
                              cosine: {hit.similarity.toFixed(4)}
                            </span>
                            <span className="text-amber-300">{hit.latencyMs}ms</span>
                          </div>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {hit.content}
                        </p>
                        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                          <span>
                            {hit.dimensions}d ({hit.embeddingSource})
                          </span>
                          <span>~{hit.tokens} tokens</span>
                          <span>
                            Indexed {new Date(hit.updatedAt).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        ) : activeSector === "bridge" ? (
          <div className="animate-enter space-y-6">
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="relative bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                {!activePlan.canAccessBridge && (
                  <div className="absolute inset-0 z-20 rounded-2xl bg-slate-950/80 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center space-y-3">
                    <Lock className="w-6 h-6 text-amber-400" />
                    <h3 className="text-sm font-bold text-white">
                      Bridge Execution Locked
                    </h3>
                    <p className="text-xs text-slate-300">
                      Review the embeddable script tags on the right. Upgrade to AI Pulse
                      ($19/mo) or Vector Hub ($24/mo) to execute live bridge gates.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleSelectPlan("ai-pulse", false)}
                      className="rounded-xl bg-indigo-400 hover:bg-indigo-300 text-slate-950 font-semibold px-4 py-2 text-xs transition cursor-pointer"
                    >
                      Unlock Bridge ($19/mo)
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-white">
                    Live Bridge Gate Tester
                  </h2>
                  <Plug className="w-4 h-4 text-indigo-400" />
                </div>
                <p className="text-xs text-slate-400">
                  Test how <code className="text-indigo-300">window.VektorisBridge</code>{" "}
                  enforces feature access for{" "}
                  <span className="text-emerald-300 font-semibold">
                    {activePlan.name}
                  </span>
                  .
                </p>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Capability / Gate Rule
                  </label>
                  <select
                    disabled={!activePlan.canAccessBridge}
                    value={bridgeGateRule}
                    onChange={(e) =>
                      setBridgeGateRule(
                        e.target.value as
                          | "telemetry"
                          | "csvCleaner"
                          | "logicBridge"
                          | "webhooks"
                      )
                    }
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-50"
                  >
                    <option value="logicBridge">logicBridge (Embed SDK)</option>
                    <option value="telemetry">telemetry (Live AI Metrics)</option>
                    <option value="csvCleaner">csvCleaner (Data Hygiene)</option>
                    <option value="webhooks">webhooks (Alert Webhooks)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    External Surface / Context Tag
                  </label>
                  <input
                    type="text"
                    disabled={!activePlan.canAccessBridge}
                    value={bridgeContextLabel}
                    onChange={(e) => setBridgeContextLabel(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-50"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!activePlan.canAccessBridge}
                    onClick={handleEvaluateBridgeGate}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-400 hover:bg-indigo-300 disabled:opacity-40 text-slate-950 font-semibold py-2.5 px-3 text-xs transition cursor-pointer"
                  >
                    Evaluate Bridge Gate
                  </button>
                  <button
                    type="button"
                    onClick={handleBridgeEmitEvent}
                    disabled={!activePlan.canAccessBridge || bridgeSendingEvent}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-emerald-300 font-semibold py-2.5 px-3 text-xs transition cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {bridgeSendingEvent ? "Sending..." : "Emit Event"}
                  </button>
                </div>

                <pre className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-[11px] text-indigo-200 overflow-x-auto">
                  {bridgeEvalOutput}
                </pre>
              </div>

              <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-white">
                      Drop-In First-Party Pixel &amp; Logic Bridge Snippet
                    </h2>
                    <p className="text-xs text-slate-400">
                      Paste into any production site to stream real visitor attribution
                      and LLM telemetry directly to Vektoris.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyBridgeSnippet}
                    className="inline-flex items-center gap-1.5 text-xs bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 px-3 py-1.5 rounded-lg transition cursor-pointer"
                  >
                    {bridgeCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Snippet
                      </>
                    )}
                  </button>
                </div>

                <pre className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs text-emerald-300 overflow-x-auto leading-relaxed">
                  {embeddedBridgeSnippet}
                </pre>
              </div>
            </section>
          </div>
        ) : activeSector === "webhooks" ? (
          <div className="animate-enter space-y-6">
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form
                onSubmit={handleCreateWebhook}
                className="relative bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
              >
                {!activePlan.canAccessWebhooks && (
                  <div className="absolute inset-0 z-20 rounded-2xl bg-slate-950/80 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center space-y-3">
                    <Lock className="w-6 h-6 text-amber-400" />
                    <h3 className="text-sm font-bold text-white">
                      Webhook Rule Creation Locked
                    </h3>
                    <p className="text-xs text-slate-300">
                      Inspect the active alert guardrails and audit log on the right.
                      Upgrade to Enterprise Grid ($89/mo) to configure live webhooks.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleSelectPlan("enterprise-grid", false)}
                      className="rounded-xl bg-rose-400 hover:bg-rose-300 text-slate-950 font-semibold px-4 py-2 text-xs transition cursor-pointer"
                    >
                      Unlock Enterprise Grid ($89/mo)
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-white">
                    Configure Alert Webhook
                  </h2>
                  <BellRing className="w-4 h-4 text-rose-400" />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Rule Name</label>
                  <input
                    type="text"
                    required
                    disabled={!activePlan.canAccessWebhooks}
                    value={whName}
                    onChange={(e) => setWhName(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Trigger Condition
                  </label>
                  <select
                    disabled={!activePlan.canAccessWebhooks}
                    value={whTrigger}
                    onChange={(e) =>
                      setWhTrigger(e.target.value as WebhookRule["triggerType"])
                    }
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white disabled:opacity-50"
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
                    disabled={!activePlan.canAccessWebhooks}
                    value={whThreshold}
                    onChange={(e) => setWhThreshold(Number(e.target.value))}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Destination Webhook URL
                  </label>
                  <input
                    type="url"
                    required
                    placeholder="https://hooks.slack.com/services/..."
                    disabled={!activePlan.canAccessWebhooks}
                    value={whUrl}
                    onChange={(e) => setWhUrl(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-emerald-300 font-mono disabled:opacity-50"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={!activePlan.canAccessWebhooks || isSavingWh}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-400 hover:bg-rose-300 disabled:opacity-40 text-slate-950 font-semibold py-2.5 px-3 text-xs transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    {isSavingWh ? "Saving..." : "Add Rule"}
                  </button>
                  <button
                    type="button"
                    disabled={!activePlan.canAccessWebhooks}
                    onClick={handleTestWebhook}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-slate-200 font-semibold py-2.5 px-3 text-xs transition cursor-pointer"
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
                            {rule.triggerType === "spend_cap"
                              ? `$${rule.thresholdValue}`
                              : `${rule.thresholdValue} ms`}
                          </td>
                          <td className="py-3 pr-3">
                            <span
                              className={`px-2 py-0.5 rounded-md font-medium ${
                                rule.active
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : "bg-slate-800 text-slate-400"
                              }`}
                            >
                              {rule.active ? "Armed" : "Paused"}
                            </span>
                          </td>
                          <td className="py-3">
                            <button
                              type="button"
                              disabled={!activePlan.canAccessWebhooks}
                              onClick={() => handleToggleWebhook(rule.id, !rule.active)}
                              className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-slate-200 cursor-pointer"
                            >
                              {rule.active ? "Pause" : "Arm"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 overflow-x-auto">
                  <h2 className="text-lg font-semibold text-white mb-4">
                    Live Webhook Dispatch Audit Log ({webhookEvents.length})
                  </h2>
                  {webhookEvents.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No breaches triggered yet.
                    </p>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2 pr-3">Time</th>
                          <th className="py-2 pr-3">Rule</th>
                          <th className="py-2 pr-3">Alert Summary</th>
                          <th className="py-2">Delivery</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {webhookEvents.map((ev) => (
                          <tr key={ev.id}>
                            <td className="py-3 pr-3 text-slate-400">{ev.time}</td>
                            <td className="py-3 pr-3 font-semibold text-white">
                              {ev.ruleName}
                            </td>
                            <td className="py-3 pr-3 text-slate-300">{ev.summary}</td>
                            <td className="py-3">
                              <span
                                className={`px-2 py-0.5 rounded-md font-medium ${
                                  ev.deliveryStatus === "dispatched"
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : ev.deliveryStatus === "simulated"
                                    ? "bg-sky-500/15 text-sky-300"
                                    : "bg-rose-500/15 text-rose-300"
                                }`}
                              >
                                {ev.deliveryStatus}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </section>
          </div>
        ) : activeSector === "vault" ? (
          <div className="animate-enter space-y-6">
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form
                onSubmit={handleCreateKey}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-white">
                    Issue Departmental Key
                  </h2>
                  <KeyRound className="w-4 h-4 text-amber-400" />
                </div>
                <p className="text-xs text-slate-400">
                  {activePlan.name} limit:{" "}
                  <span className="text-amber-300 font-semibold">
                    {apiKeys.length} /{" "}
                    {activePlan.maxKeys === 999 ? "Unlimited" : activePlan.maxKeys}
                  </span>{" "}
                  keys used.
                </p>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Key Label</label>
                  <input
                    type="text"
                    required
                    value={newKeyLabel}
                    onChange={(e) => setNewKeyLabel(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Department / Tenant
                  </label>
                  <select
                    value={newKeyDept}
                    onChange={(e) => setNewKeyDept(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
                  >
                    <option value="Engineering">Engineering</option>
                    <option value="Data Science">Data Science</option>
                    <option value="Customer Support">Customer Support</option>
                    <option value="Product AI">Product AI</option>
                    <option value="Finance & Risk">Finance &amp; Risk</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={isCreatingKey}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-semibold py-2.5 px-4 text-sm transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {isCreatingKey ? "Minting..." : "Mint New API Key"}
                </button>
              </form>

              <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 overflow-x-auto">
                <h2 className="text-lg font-semibold text-white mb-4">
                  Organization API Key Registry
                </h2>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-3">Label</th>
                      <th className="py-2 pr-3">Department</th>
                      <th className="py-2 pr-3">Key Token</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {apiKeys.map((k) => (
                      <tr key={k.id}>
                        <td className="py-3 pr-3 font-semibold text-white">{k.label}</td>
                        <td className="py-3 pr-3 text-sky-300">{k.department}</td>
                        <td className="py-3 pr-3 font-mono text-emerald-300">{k.key}</td>
                        <td className="py-3 pr-3">
                          <span
                            className={`px-2 py-0.5 rounded-md font-medium ${
                              k.active
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-rose-500/15 text-rose-300"
                            }`}
                          >
                            {k.active ? "Active" : "Revoked"}
                          </span>
                        </td>
                        <td className="py-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveIngestKey(k.key)}
                            className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
                          >
                            Use Key
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleKey(k.id, !k.active)}
                            className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-amber-300 cursor-pointer"
                          >
                            {k.active ? "Revoke" : "Activate"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        ) : activeSector === "analytics" ? (
          <div className="animate-enter space-y-6">
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                    Stage 1 • Define Goals
                  </span>
                  <Target className="w-4 h-4 text-sky-400" />
                </div>
                <h2 className="text-base font-semibold text-white">
                  Business Question &amp; Objective
                </h2>
                <select
                  disabled={!activePlan.canAccessAnalytics}
                  value={analysisGoal}
                  onChange={(e) => setAnalysisGoal(e.target.value as AnalysisGoal)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white disabled:opacity-50"
                >
                  <option value="cost_optimization">
                    Cost &amp; Unit Economics Optimization
                  </option>
                  <option value="sla_bottlenecks">
                    SLA &amp; Latency Bottleneck Diagnosis
                  </option>
                  <option value="anomaly_detection">
                    Statistical Anomaly &amp; Outlier Detection
                  </option>
                  <option value="executive_discovery">
                    General Executive Discovery &amp; Forecasting
                  </option>
                </select>
                <p className="text-xs text-slate-400 leading-relaxed bg-slate-950/70 border border-slate-800/80 rounded-xl p-3">
                  {GOAL_META[analysisGoal].question}
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                    Stage 2 • Collect Data
                  </span>
                  <Database className="w-4 h-4 text-emerald-400" />
                </div>
                <h2 className="text-base font-semibold text-white">
                  Live Telemetry or Uploaded Dataset
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!activePlan.canAccessAnalytics}
                    onClick={() => setDataSourceMode("telemetry")}
                    className={`px-3 py-2 rounded-xl text-xs font-medium border transition cursor-pointer disabled:opacity-50 ${
                      dataSourceMode === "telemetry"
                        ? "bg-emerald-500/15 border-emerald-500 text-emerald-300"
                        : "bg-slate-950 border-slate-800 text-slate-400"
                    }`}
                  >
                    Live Telemetry ({logs.length})
                  </button>
                  <button
                    type="button"
                    disabled={!activePlan.canAccessAnalytics}
                    onClick={() => setDataSourceMode("external_csv")}
                    className={`px-3 py-2 rounded-xl text-xs font-medium border transition cursor-pointer disabled:opacity-50 ${
                      dataSourceMode === "external_csv"
                        ? "bg-emerald-500/15 border-emerald-500 text-emerald-300"
                        : "bg-slate-950 border-slate-800 text-slate-400"
                    }`}
                  >
                    Uploaded CSV ({externalRecords.length})
                  </button>
                </div>

                <label
                  className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-200 transition ${
                    activePlan.canAccessAnalytics
                      ? "hover:bg-slate-800 cursor-pointer"
                      : "opacity-40 pointer-events-none"
                  }`}
                >
                  <Upload className="w-3.5 h-3.5 text-sky-400" />
                  Upload Real CSV / JSON File
                  <input
                    type="file"
                    accept=".csv,.json"
                    disabled={!activePlan.canAccessAnalytics}
                    onChange={handleCsvUpload}
                    className="hidden"
                  />
                </label>
                <p className="text-[11px] text-slate-500 truncate">
                  Active Source:{" "}
                  <span className="text-slate-300 font-medium">
                    {dataSourceMode === "external_csv"
                      ? externalDatasetName
                      : "Live /api/telemetry Stream"}
                  </span>{" "}
                  ({cleaningReport.originalCount} real rows)
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                    Stage 3 • Clean &amp; Prepare
                  </span>
                  <Wand2 className="w-4 h-4 text-amber-400" />
                </div>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-white">
                    Automated Data Hygiene
                  </h2>
                  <button
                    type="button"
                    disabled={!activePlan.canAccessAnalytics}
                    onClick={() => setApplyCleaning((prev) => !prev)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-40 ${
                      applyCleaning
                        ? "bg-emerald-500 text-slate-950"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {applyCleaning ? "Auto-Clean ON" : "Raw Uncleaned"}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                  <div>
                    <p className="text-sm font-bold text-rose-400">
                      {cleaningReport.duplicatesRemoved}
                    </p>
                    <p className="text-[10px] text-slate-500">Duplicates</p>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-amber-300">
                      {cleaningReport.missingFilled}
                    </p>
                    <p className="text-[10px] text-slate-500">Nulls Imputed</p>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-emerald-400">
                      {cleaningReport.qualityScoreAfter}%
                    </p>
                    <p className="text-[10px] text-slate-500">Health Score</p>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  {applyCleaning
                    ? `Deduplicated & median-imputed ${cleaningReport.originalCount} → ${cleaningReport.cleanedCount} clean records.`
                    : `Showing uncleaned raw records (${cleaningReport.qualityScoreBefore}% integrity).`}
                </p>
              </div>
            </section>

            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-purple-400">
                    Stage 4 • Analyze &amp; Model
                  </span>
                  <h2 className="text-lg font-semibold text-white">
                    Statistical Distribution, Trend Slopes &amp; Z-Score Outlier Engine
                  </h2>
                </div>
                <span className="text-xs text-slate-400">
                  Modeling {preparedDataset.length} prepared records across{" "}
                  {numericColumns.length} numeric dimensions
                </span>
              </div>

              {columnModels.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">
                  No records loaded yet. Upload a CSV/JSON file or ingest live telemetry
                  calls to compute statistical models.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-4">Numeric Feature</th>
                        <th className="py-2 pr-4">Mean</th>
                        <th className="py-2 pr-4">Median</th>
                        <th className="py-2 pr-4">Std Dev (σ)</th>
                        <th className="py-2 pr-4">Min / Max</th>
                        <th className="py-2 pr-4">Z-Outliers</th>
                        <th className="py-2">Trend Slope</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {columnModels.map((stat) => (
                        <tr key={stat.column}>
                          <td className="py-3 pr-4 font-semibold text-white">
                            {stat.column}
                          </td>
                          <td className="py-3 pr-4 text-slate-200">
                            {stat.mean.toFixed(3)}
                          </td>
                          <td className="py-3 pr-4 text-sky-300">
                            {stat.median.toFixed(3)}
                          </td>
                          <td className="py-3 pr-4 text-slate-300">
                            {stat.stdDev.toFixed(3)}
                          </td>
                          <td className="py-3 pr-4 text-slate-400">
                            {stat.min.toFixed(2)} – {stat.max.toFixed(2)}
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`px-2 py-0.5 rounded-md font-medium ${
                                stat.outlierCount > 0
                                  ? "bg-rose-500/15 text-rose-300"
                                  : "bg-emerald-500/10 text-emerald-300"
                              }`}
                            >
                              {stat.outlierCount} detected
                            </span>
                          </td>
                          <td className="py-3 font-mono text-emerald-400">
                            {stat.trendSlope >= 0 ? "+" : ""}
                            {stat.trendSlope.toFixed(4)} / row
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                      Stage 5 • Interpret &amp; Share
                    </span>
                    <h2 className="text-lg font-semibold text-white">
                      Dimensional Aggregation Chart
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={activeGroupCol}
                      onChange={(e) => setSelectedGroupCol(e.target.value)}
                      className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                    >
                      {categoricalColumns.map((c) => (
                        <option key={c} value={c}>
                          Group by: {c}
                        </option>
                      ))}
                    </select>
                    <select
                      value={activeMetricCol}
                      onChange={(e) => setSelectedMetricCol(e.target.value)}
                      className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                    >
                      {numericColumns.map((c) => (
                        <option key={c} value={c}>
                          Metric: {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="h-64 w-full">
                  {groupedChartData.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500">
                      Upload a CSV or ingest telemetry to visualize real aggregations.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={groupedChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="group" stroke="#94a3b8" fontSize={12} />
                        <YAxis stroke="#94a3b8" fontSize={12} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0f172a",
                            borderColor: "#334155",
                            borderRadius: "12px",
                          }}
                        />
                        <Bar
                          dataKey="total"
                          name={`Total ${activeMetricCol}`}
                          radius={[8, 8, 0, 0]}
                        >
                          {groupedChartData.map((_, idx) => (
                            <Cell
                              key={idx}
                              fill={
                                ["#38bdf8", "#10b981", "#f59e0b", "#a855f7", "#f43f5e"][
                                  idx % 5
                                ]
                              }
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-white flex items-center gap-2">
                    <Lightbulb className="w-4 h-4 text-amber-400" />
                    Executive Findings &amp; Decisions
                  </h2>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                </div>

                <ul className="space-y-3">
                  {executiveInsights.map((insight, index) => (
                    <li
                      key={index}
                      className="text-xs text-slate-300 leading-relaxed bg-slate-950/80 border border-slate-800 rounded-xl p-3"
                    >
                      {insight}
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="relative bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                {!activePlan.canUseFinopsSim && (
                  <div className="absolute inset-0 z-20 rounded-2xl bg-slate-950/80 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center space-y-3">
                    <Lock className="w-5 h-5 text-amber-400" />
                    <h3 className="text-sm font-bold text-white">
                      FinOps Burn Simulator Locked
                    </h3>
                    <p className="text-xs text-slate-300">
                      Available on Growth Ops ($59/mo) and Enterprise Grid ($89/mo).
                    </p>
                    <button
                      type="button"
                      onClick={() => handleSelectPlan("growth-ops", false)}
                      className="rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold px-3.5 py-1.5 text-xs transition cursor-pointer"
                    >
                      Unlock Growth Ops ($59/mo)
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-white flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-emerald-400" />
                    FinOps 90-Day Burn Simulator
                  </h2>
                </div>
                <p className="text-xs text-slate-400">
                  Projects 90-day burn directly from your real recorded telemetry spend.
                </p>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Daily Scale Factor</span>
                    <span className="font-mono text-sky-400">
                      {dailyVolumeMultiplier}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="100"
                    disabled={!activePlan.canUseFinopsSim}
                    value={dailyVolumeMultiplier}
                    onChange={(e) => setDailyVolumeMultiplier(Number(e.target.value))}
                    className="w-full accent-sky-400 cursor-pointer disabled:opacity-50"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Smart Tier Routing Share</span>
                    <span className="font-mono text-emerald-400">
                      {smartRoutingSharePct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="90"
                    step="5"
                    disabled={!activePlan.canUseFinopsSim}
                    value={smartRoutingSharePct}
                    onChange={(e) => setSmartRoutingSharePct(Number(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer disabled:opacity-50"
                  />
                </div>

                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-1">
                  <p className="text-[11px] text-slate-400">Projected 90-Day Savings</p>
                  <p className="text-xl font-bold text-emerald-400">
                    +${finopsSimulation.ninetyDaySavings.toFixed(2)} USD
                  </p>
                </div>
              </div>

              <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-white">
                    Baseline vs. Smart-Routed Burn Projection ($ USD)
                  </h2>
                  <span className="text-xs text-slate-400">
                    30d Optimized: ${finopsSimulation.projectedMonthlyOptimized.toFixed(2)}
                  </span>
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={finopsSimulation.horizons}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="horizon" stroke="#94a3b8" fontSize={12} />
                      <YAxis stroke="#94a3b8" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0f172a",
                          borderColor: "#334155",
                          borderRadius: "12px",
                        }}
                      />
                      <Bar
                        dataKey="baseline"
                        name="Unoptimized Baseline ($)"
                        fill="#f59e0b"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="optimized"
                        name="Smart-Routed Spend ($)"
                        fill="#10b981"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>
          </div>
        ) : (
          <div className="animate-enter space-y-6">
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

                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Filter model or time..."
                    value={telemetrySearch}
                    onChange={(e) => setTelemetrySearch(e.target.value)}
                    className="pl-8 pr-3 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500"
                  />
                </div>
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
                    onChange={(e) =>
                      setBudgetCapUsd(Math.max(0.01, Number(e.target.value)))
                    }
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

            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="card-luxury bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <div className="flex items-center justify-between text-slate-400 text-sm">
                  <span>Tracked LLM Spend</span>
                  <DollarSign className="w-4 h-4 text-emerald-400" />
                </div>
                <p className="text-2xl font-bold text-white mt-2">
                  ${totals.totalSpend.toFixed(4)}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Avg ${totals.avgCostPerCall.toFixed(5)} / request
                </p>
              </div>

              <div className="card-luxury bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <div className="flex items-center justify-between text-slate-400 text-sm">
                  <span>Total Tokens Processed</span>
                  <Layers className="w-4 h-4 text-sky-400" />
                </div>
                <p className="text-2xl font-bold text-white mt-2">
                  {totals.totalTokens.toLocaleString()}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Avg {totals.avgTokensPerCall.toLocaleString()} tokens / call
                </p>
              </div>

              <div className="card-luxury bg-slate-900 border border-slate-800 rounded-2xl p-5">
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

              <div className="card-luxury bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <div className="flex items-center justify-between text-slate-400 text-sm">
                  <span>Tail Latency (P95 SLA)</span>
                  <Gauge className="w-4 h-4 text-purple-400" />
                </div>
                <p className="text-2xl font-bold text-white mt-2">
                  {totals.p95Latency} ms
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  ${totals.costPer1kTokens.toFixed(5)} / 1K tokens
                </p>
              </div>
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-base font-semibold text-white flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-emerald-400" />
                      Cumulative Cost Curve (USD)
                    </h2>
                  </div>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} />
                        <YAxis stroke="#94a3b8" fontSize={11} />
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

                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-base font-semibold text-white flex items-center gap-2">
                      <Zap className="w-4 h-4 text-amber-400" />
                      Request Latency Trend (ms)
                    </h2>
                  </div>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} />
                        <YAxis stroke="#94a3b8" fontSize={11} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0f172a",
                            borderColor: "#334155",
                            borderRadius: "12px",
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="latency"
                          stroke="#f59e0b"
                          fill="#f59e0b"
                          fillOpacity={0.2}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <form
                onSubmit={handleLogCall}
                className="relative bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
              >
                {!activePlan.canAccessTelemetry && (
                  <div className="absolute inset-0 z-20 rounded-2xl bg-slate-950/80 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center space-y-3">
                    <Lock className="w-6 h-6 text-amber-400" />
                    <h3 className="text-sm font-bold text-white">
                      Live Telemetry Ingestion Locked
                    </h3>
                    <p className="text-xs text-slate-300">
                      Inspect the real-time spend and latency curves on the left. Upgrade
                      to AI Pulse ($19/mo) to ingest live LLM events.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleSelectPlan("ai-pulse", false)}
                      className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2 text-xs transition cursor-pointer"
                    >
                      Unlock AI Pulse ($19/mo)
                    </button>
                  </div>
                )}

                <h2 className="text-lg font-semibold text-white">Send Live Telemetry</h2>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Model</label>
                  <select
                    disabled={!activePlan.canAccessTelemetry}
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white disabled:opacity-50"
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
                  <label className="block text-xs text-slate-400 mb-1">
                    Input Tokens
                  </label>
                  <input
                    type="number"
                    disabled={!activePlan.canAccessTelemetry}
                    value={inputTokens}
                    onChange={(e) => setInputTokens(Number(e.target.value))}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Output Tokens
                  </label>
                  <input
                    type="number"
                    disabled={!activePlan.canAccessTelemetry}
                    value={outputTokens}
                    onChange={(e) => setOutputTokens(Number(e.target.value))}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white disabled:opacity-50"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!activePlan.canAccessTelemetry || isSending}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold py-2.5 px-4 text-sm transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {isSending ? "Sending..." : "Ingest API Call"}
                </button>
              </form>
            </section>

            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 overflow-x-auto">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-white">
                  Model Cost &amp; Speed Leaderboard ({modelLeaderboard.length})
                </h2>
                <span className="text-xs text-slate-400">
                  Ranked by cumulative spend
                </span>
              </div>
              {modelLeaderboard.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No model metrics available yet.
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-4">Model</th>
                      <th className="py-2 pr-4">Provider</th>
                      <th className="py-2 pr-4">Calls</th>
                      <th className="py-2 pr-4">Avg Latency</th>
                      <th className="py-2 pr-4">Cost / 1K Tokens</th>
                      <th className="py-2">Total Spend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {modelLeaderboard.map((row) => (
                      <tr key={row.model}>
                        <td className="py-2.5 pr-4 font-semibold text-white">
                          {row.model}
                        </td>
                        <td className="py-2.5 pr-4 text-sky-300">{row.provider}</td>
                        <td className="py-2.5 pr-4 text-slate-300">{row.calls}</td>
                        <td className="py-2.5 pr-4 font-mono text-amber-300">
                          {row.avgLatencyMs} ms
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-purple-300">
                          ${row.costPer1k.toFixed(5)}
                        </td>
                        <td className="py-2.5 font-mono text-emerald-400">
                          ${row.totalCostUsd.toFixed(5)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-emerald-400" />
                    Drop-In Enterprise SDK Hub
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Wrap any OpenAI, Anthropic, or Gemini production call in 3 lines using
                    your active key (
                    <code className="text-emerald-300">{activeIngestKey}</code>).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5">
                    {(["typescript", "python", "curl"] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setSdkLang(lang)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium uppercase transition cursor-pointer ${
                          sdkLang === lang
                            ? "bg-emerald-500 text-slate-950 font-semibold"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>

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
                        Copy SDK
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadSdkFile}
                    className="inline-flex items-center gap-1.5 text-xs bg-slate-950 hover:bg-slate-800 border border-slate-700 text-sky-300 px-3 py-1.5 rounded-lg transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download File
                  </button>
                </div>
              </div>

              <pre className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs text-emerald-300 overflow-x-auto leading-relaxed">
                {activeSdkCode}
              </pre>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}