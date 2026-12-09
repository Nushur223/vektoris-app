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

interface VectorDocChunk {
  id: string;
  title: string;
  backend: VectorBackend;
  namespace: string;
  dimensions: number;
  tokens: number;
  content: string;
  updatedAt: string;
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
  canAccessBridge: boolean;
  canAccessWebhooks: boolean;
  canExportReport: boolean;
  canUseFinopsSim: boolean;
  defaultSector: ActiveSector;
  features: string[];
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

const INITIAL_VECTOR_DOCS: VectorDocChunk[] = [
  {
    id: "vec_101",
    title: "Enterprise Refund & SLA Policy v4.2",
    backend: "Pinecone",
    namespace: "customer-support",
    dimensions: 1536,
    tokens: 420,
    content:
      "Enterprise customers qualify for automatic 15% SLA credits when P95 API latency exceeds 900ms for more than 10 consecutive minutes.",
    updatedAt: "2 mins ago",
  },
  {
    id: "vec_102",
    title: "SOC2 Type II Encryption & Key Rotation Runbook",
    backend: "pgvector",
    namespace: "security-compliance",
    dimensions: 1536,
    tokens: 510,
    content:
      "All ingestion tokens must rotate every 90 days via the Vektoris Key Vault. Revoked keys fail authentication immediately across all endpoints.",
    updatedAt: "14 mins ago",
  },
  {
    id: "vec_103",
    title: "Multi-Region Warehouse & Fulfillment Routing Spec",
    backend: "Qdrant",
    namespace: "supply-chain-ops",
    dimensions: 3072,
    tokens: 680,
    content:
      "Orders originating in Europe route to Frankfurt fulfillment hubs unless inventory drops below 12%, triggering Dublin failover.",
    updatedAt: "31 mins ago",
  },
  {
    id: "vec_104",
    title: "LLM Model Fallback & Cost Guardrail Playbook",
    backend: "Weaviate",
    namespace: "ai-platform",
    dimensions: 1536,
    tokens: 390,
    content:
      "Route classification and summarization prompts to gemini-2.5-flash when daily spend exceeds 75% of budget cap, reserving gpt-4o for reasoning.",
    updatedAt: "1 hr ago",
  },
];

const PLANS: PlanEntitlements[] = [
  {
    id: "csv-solo",
    name: "CSV & Data Hygiene",
    audience: "Local shops, freelancers, ops leads",
    price: "$9",
    cadence: "/ month",
    tag: "Separate Data Plan",
    summary:
      "Dedicated spreadsheet & CSV/JSON cleaning, duplicate removal, null imputation, Z-score stats, and clean CSV exports—without paying for AI telemetry or vector hubs.",
    maxKeys: 1,
    canAccessTelemetry: false,
    canAccessAnalytics: true,
    canAccessVectorHub: false,
    canAccessBridge: false,
    canAccessWebhooks: false,
    canExportReport: false,
    canUseFinopsSim: false,
    defaultSector: "analytics",
    features: [
      "5-Stage Data Analytics & CSV/JSON cleaning",
      "Cleaned CSV download + 1 API key",
      "Preview-only: Vector Hub, AI Telemetry, Bridge & Alerts",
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
      "Built for teams tracking OpenAI, Anthropic, and Gemini spend/latency plus embedding the Vektoris Logic Bridge into external websites or apps.",
    maxKeys: 3,
    canAccessTelemetry: true,
    canAccessAnalytics: false,
    canAccessVectorHub: false,
    canAccessBridge: true,
    canAccessWebhooks: false,
    canExportReport: false,
    canUseFinopsSim: false,
    defaultSector: "telemetry",
    features: [
      "Live LLM Telemetry, P50/P95 & model leaderboard",
      "Embedded Logic Bridge (<script> + window.VektorisBridge)",
      "Up to 3 departmental API keys",
      "Preview-only: Vector Hub, CSV Studio & Alert Webhooks",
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
      "Unified vector database gateway to index, namespace, and semantically search enterprise docs across Pinecone, pgvector, Qdrant, and Weaviate simultaneously.",
    maxKeys: 5,
    canAccessTelemetry: false,
    canAccessAnalytics: false,
    canAccessVectorHub: true,
    canAccessBridge: true,
    canAccessWebhooks: false,
    canExportReport: false,
    canUseFinopsSim: false,
    defaultSector: "vector",
    features: [
      "Unified Vector Gateway (Pinecone, pgvector, Qdrant, Weaviate)",
      "Live multi-backend doc indexing & similarity search",
      "Embedded Logic Bridge + up to 5 API keys",
      "Preview-only: Telemetry, CSV Studio & Alert Webhooks",
    ],
  },
  {
    id: "growth-ops",
    name: "Growth Ops Bundle",
    audience: "Scaling teams & multi-product orgs",
    price: "$49",
    cadence: "/ month",
    tag: "Most popular • AI + Vector + Data + Bridge",
    summary:
      "Combines Live AI Telemetry, Vector Context Hub, 5-Stage Data Analytics, Embedded Logic Bridge, 90-day FinOps simulation, Executive Markdown reports, and 10 keys.",
    maxKeys: 10,
    canAccessTelemetry: true,
    canAccessAnalytics: true,
    canAccessVectorHub: true,
    canAccessBridge: true,
    canAccessWebhooks: false,
    canExportReport: true,
    canUseFinopsSim: true,
    defaultSector: "vector",
    features: [
      "Full Telemetry + Vector Context Hub + CSV Studio + Bridge",
      "90-Day FinOps Simulator + Executive Report (.md) export",
      "Up to 10 departmental API keys",
      "Preview-only: Automated SLA & Spend Alert Webhooks",
    ],
  },
  {
    id: "enterprise-grid",
    name: "Enterprise Grid",
    audience: "High-volume & multi-department companies",
    price: "$89",
    cadence: "/ month",
    tag: "100% Unlocked + Automated Webhooks",
    summary:
      "Every single Vektoris module unlocked for production: unlimited API keys, automated Slack/webhook SLA & spend alerts, Vector Context Hub, Telemetry, CSV Studio, and Bridge.",
    maxKeys: 999,
    canAccessTelemetry: true,
    canAccessAnalytics: true,
    canAccessVectorHub: true,
    canAccessBridge: true,
    canAccessWebhooks: true,
    canExportReport: true,
    canUseFinopsSim: true,
    defaultSector: "webhooks",
    features: [
      "100% of modules unlocked with zero restrictions",
      "Automated SLA & spend cap webhook dispatches",
      "Unlimited departmental API keys",
      "Multi-backend Vector Gateway + Telemetry + CSV + Bridge",
    ],
  },
];

const PLATFORM_CATALOG = [
  {
    module: "Vector Context Hub",
    planBadge: "Vector Hub ($24) / Growth ($49) / Enterprise ($89)",
    whatItDoes:
      "Unified vector database gateway that indexes and searches enterprise documentation across Pinecone, pgvector, Qdrant, and Weaviate in a single query.",
    whoUsesIt:
      "Support teams, internal knowledge portals, legal/compliance RAG pipelines, and engineering docs search.",
  },
  {
    module: "Live LLM Telemetry & FinOps",
    planBadge: "AI Pulse ($19) / Growth ($49) / Enterprise ($89)",
    whatItDoes:
      "Tracks exact USD spend, input/output token counts, P50/P95 tail latency, provider split (OpenAI, Anthropic, Google), and 90-day smart routing savings.",
    whoUsesIt:
      "AI startups, SaaS product teams, and CTOs preventing surprise API bills or slow responses.",
  },
  {
    module: "5-Stage Data & CSV Hygiene",
    planBadge: "CSV Solo ($9) / Growth ($49) / Enterprise ($89)",
    whatItDoes:
      "Ingests messy CSV/JSON spreadsheets, removes duplicate rows, median-imputes null values, detects Z-score outliers, computes trend slopes, and exports clean files.",
    whoUsesIt:
      "E-commerce shops, finance ops, analysts, and local businesses cleaning sales/ops exports.",
  },
  {
    module: "Embedded Logic Bridge",
    planBadge: "AI Pulse ($19) / Vector Hub ($24) / Growth / Enterprise",
    whatItDoes:
      "Drop-in <script src=\"/embed/vektoris-bridge.js\"> library exposing window.VektorisBridge to evaluate plan gates and emit telemetry from any external website.",
    whoUsesIt:
      "Web agencies, multi-site businesses, and SaaS apps embedding Vektoris logic into client frontends.",
  },
  {
    module: "Departmental API Key Vault",
    planBadge: "All Plans (1 to Unlimited Keys by Tier)",
    whatItDoes:
      "Mints, scopes, activates, and revokes vk_live_... ingestion tokens per department (Engineering, Support, Finance, Data Science) with instant enforcement.",
    whoUsesIt:
      "Security leads and multi-team organizations isolating usage and revoking compromised keys.",
  },
  {
    module: "Automated SLA & Spend Webhooks",
    planBadge: "Enterprise Grid ($89)",
    whatItDoes:
      "Monitors live telemetry against latency SLA thresholds and cumulative spend caps, firing JSON alerts to Slack, Discord, or PagerDuty with a full audit log.",
    whoUsesIt:
      "Production DevOps, SREs, and finance controllers requiring automated incident alerts.",
  },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Explore Everything Free in Live Preview",
    desc: "Before paying a cent, open any paid tab—Vector Context Hub, Telemetry, Bridge, or Alerts—in interactive Preview Mode to test the exact UI and workflows.",
  },
  {
    step: "02",
    title: "Pick Only the Plan That Matches Your Stack",
    desc: "Pay $9/mo for CSV hygiene, $19/mo for AI Pulse + Bridge, $24/mo for Vector Context Hub, $49/mo for Growth Ops, or $89/mo for full Enterprise Grid.",
  },
  {
    step: "03",
    title: "Connect SDK, Vector Stores, CSVs, or Bridge",
    desc: "Stream LLM events, index docs across Pinecone/pgvector/Qdrant/Weaviate, clean spreadsheets, and trigger automated webhooks in real time.",
  },
];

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

  const [currentPlanId, setCurrentPlanId] = useState<PlanId>("csv-solo");
  const [activeSector, setActiveSector] = useState<ActiveSector>("landing");
  const [statusBanner, setStatusBanner] = useState<string>("");

  const [vectorDocs, setVectorDocs] = useState<VectorDocChunk[]>(INITIAL_VECTOR_DOCS);
  const [vectorSearchQuery, setVectorSearchQuery] = useState<string>(
    "latency SLA credit refund policy"
  );
  const [vectorBackendFilter, setVectorBackendFilter] = useState<string>("ALL");
  const [newDocTitle, setNewDocTitle] = useState<string>(
    "Q1 Enterprise Onboarding & Billing Guide"
  );
  const [newDocBackend, setNewDocBackend] = useState<VectorBackend>("Pinecone");
  const [newDocNamespace, setNewDocNamespace] = useState<string>("enterprise-docs");
  const [newDocContent, setNewDocContent] = useState<string>(
    "All annual enterprise contracts include dedicated pgvector and Pinecone namespaces with sub-50ms hybrid semantic search."
  );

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
  const [dataSourceMode, setDataSourceMode] = useState<DataSourceMode>("external_csv");
  const [externalRecords, setExternalRecords] = useState<RawRecord[]>(() =>
    parseCsvText(SAMPLE_DIRTY_CSV)
  );
  const [externalDatasetName, setExternalDatasetName] = useState<string>(
    "enterprise_ai_ops_q4.csv"
  );
  const [applyCleaning, setApplyCleaning] = useState<boolean>(true);
  const [selectedMetricCol, setSelectedMetricCol] = useState<string>("");
  const [selectedGroupCol, setSelectedGroupCol] = useState<string>("");

  const activePlan = useMemo(
    () => PLANS.find((p) => p.id === currentPlanId) ?? PLANS[0],
    [currentPlanId]
  );

  const isPreviewingLockedSector = useMemo(() => {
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

  function handleSelectPlan(planId: PlanId, navigateToDefault = true) {
    const chosen = PLANS.find((p) => p.id === planId) ?? PLANS[0];
    setCurrentPlanId(chosen.id);
    setStatusBanner("");
    if (!chosen.canAccessTelemetry) {
      setDataSourceMode("external_csv");
    }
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

  const vectorSearchResults = useMemo(() => {
    const terms = vectorSearchQuery
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 1);

    return vectorDocs
      .filter(
        (doc) => vectorBackendFilter === "ALL" || doc.backend === vectorBackendFilter
      )
      .map((doc) => {
        const haystack =
          `${doc.title} ${doc.content} ${doc.namespace} ${doc.backend}`.toLowerCase();
        let hits = 0;
        for (const t of terms) {
          if (haystack.includes(t)) hits += 1;
        }
        const rawScore =
          terms.length > 0 ? 0.68 + (hits / terms.length) * 0.31 : 0.85;
        return {
          ...doc,
          similarity: Number(Math.min(0.99, rawScore).toFixed(3)),
          latencyMs:
            doc.backend === "Pinecone"
              ? 18
              : doc.backend === "Qdrant"
              ? 14
              : doc.backend === "pgvector"
              ? 24
              : 21,
        };
      })
      .sort((a, b) => b.similarity - a.similarity);
  }, [vectorDocs, vectorSearchQuery, vectorBackendFilter]);

  function handleIndexVectorDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!newDocTitle.trim() || !newDocContent.trim()) return;
    const approxTokens = Math.max(45, Math.round(newDocContent.trim().split(/\s+/).length * 1.4));
    const created: VectorDocChunk = {
      id: `vec_${Date.now().toString().slice(-4)}`,
      title: newDocTitle.trim(),
      backend: newDocBackend,
      namespace: newDocNamespace.trim() || "default",
      dimensions: newDocBackend === "Qdrant" ? 3072 : 1536,
      tokens: approxTokens,
      content: newDocContent.trim(),
      updatedAt: "Just now",
    };
    setVectorDocs((prev) => [created, ...prev]);
    setNewDocTitle("");
    setNewDocContent("");
  }

  function handleEvaluateBridgeGate() {
    if (typeof window === "undefined") return;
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
    if (typeof window === "undefined") return;
    setBridgeSendingEvent(true);
    try {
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
        latencyMs: 520,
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
        "No records loaded yet. Load the sample CSV or ingest live telemetry to run the 5-stage analysis pipeline.",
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

  const providerSplit = useMemo(() => {
    const totalAll = filteredLogs.reduce((acc, item) => acc + item.costUsd, 0);
    const providers: Provider[] = ["OpenAI", "Anthropic", "Google"];

    return providers.map((prov) => {
      const rows = filteredLogs.filter((l) => l.provider === prov);
      const spendUsd = rows.reduce((acc, l) => acc + l.costUsd, 0);
      const sharePct = totalAll > 0 ? Math.round((spendUsd / totalAll) * 100) : 0;
      return {
        provider: prov,
        calls: rows.length,
        spendUsd,
        sharePct,
      };
    });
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

  const embeddedBridgeSnippet = `<script
  src="${origin}/embed/vektoris-bridge.js"
  data-plan="${currentPlanId}"
  data-key="${activeIngestKey}"
  data-endpoint="${origin}"
></script>
<script>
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
        `Preview Notice: Executive Report (.md) export is included in Growth Ops ($49/mo) and Enterprise Grid ($89/mo). Switch plans anytime to export.`
      );
      return;
    }
    const goalInfo = GOAL_META[analysisGoal];
    const lines = [
      `# VEKTORIS ENTERPRISE DATA ANALYSIS REPORT`,
      `Generated: ${new Date().toISOString()}`,
      `Plan Tier: ${activePlan.name} (${activePlan.price} ${activePlan.cadence})`,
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
            <div className="inline-flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-medium">
                <Sparkles className="w-3.5 h-3.5" />
                VEKTORIS • VECTOR CONTEXT HUB, TELEMETRY &amp; LOGIC BRIDGE
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/15 border border-purple-500/35 text-purple-300 text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Active Plan: {activePlan.name} ({activePlan.price}
                {activePlan.cadence})
              </span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white">
              Vektoris Command &amp; Vector Context Platform
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Complete platform breakdown, transparent modular pricing, live interactive
              previews of every paid feature, multi-backend Vector Context Hub, and AI
              observability.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex flex-wrap rounded-xl bg-slate-900 border border-slate-800 p-1">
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
                  <Eye className="w-3.5 h-3.5 text-amber-400" />
                )}
                Vector Hub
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
                  <Eye className="w-3.5 h-3.5 text-amber-400" />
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
                  <Eye className="w-3.5 h-3.5 text-amber-400" />
                )}
                Live Telemetry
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
                  <Eye className="w-3.5 h-3.5 text-amber-400" />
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
                  <Eye className="w-3.5 h-3.5 text-amber-400" />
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
              }}
              className="inline-flex items-center gap-1.5 text-xs text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700 px-3.5 py-2.5 rounded-xl transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
              Sync
            </button>
          </div>
        </header>

        {isPreviewingLockedSector && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl bg-amber-500/10 border border-amber-500/40 px-4 py-3 text-xs text-amber-100">
            <div className="flex items-center gap-2.5">
              <Eye className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>Interactive Paid Feature Preview:</strong> You are exploring{" "}
                <strong className="uppercase">{activeSector}</strong> before purchasing
                it on your current <strong>{activePlan.name}</strong> plan. Test how
                everything works right here—or upgrade to unlock production access.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleSelectPlan("growth-ops", false)}
                className="rounded-lg bg-slate-900 hover:bg-slate-800 border border-amber-400/50 text-amber-200 font-semibold px-3 py-1.5 text-xs transition cursor-pointer"
              >
                Growth Ops ($49/mo)
              </button>
              <button
                type="button"
                onClick={() => handleSelectPlan("enterprise-grid", false)}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold px-3 py-1.5 text-xs transition cursor-pointer"
              >
                Unlock All ($89/mo)
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {statusBanner && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl bg-sky-500/10 border border-sky-500/40 px-4 py-3 text-xs text-sky-100">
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
          <div className="space-y-10">
            <section className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-4">
                <span className="inline-block text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Complete Platform Guide • Built for Every Business
                </span>
                <h2 className="text-3xl md:text-4xl font-bold text-white leading-tight">
                  Unified Vector Search, AI Cost Observability, Data Hygiene &amp; Logic
                  Bridge.
                </h2>
                <p className="text-sm md:text-base text-slate-300 leading-relaxed">
                  Vektoris is an all-in-one operational control plane for modern businesses
                  and engineering teams. Whether you are a local shop cleaning CSV exports
                  ($9/mo), an AI app tracking LLM spend + embedding our Logic Bridge
                  ($19/mo), a RAG team indexing docs across{" "}
                  <strong className="text-cyan-300">
                    Pinecone, pgvector, Qdrant &amp; Weaviate
                  </strong>{" "}
                  via our <strong className="text-white">Vector Context Hub</strong>{" "}
                  ($24/mo), or an enterprise running automated SLA webhooks ($89/mo)—you
                  can <strong className="text-emerald-300">preview every paid screen live</strong>{" "}
                  before choosing a plan.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => handleNavigateSector("vector")}
                    className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold px-5 py-3 text-xs sm:text-sm transition cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    Preview Vector Context Hub
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigateSector("telemetry")}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-5 py-3 text-xs sm:text-sm transition cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    Preview Live AI Telemetry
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

              <div className="lg:col-span-5 bg-slate-950 border border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-purple-300">
                    YOUR CURRENT PLAN &amp; PREVIEW ACCESS
                  </span>
                  <span className="text-xs font-mono text-emerald-400">
                    {activePlan.name}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Every tab in the top navigation bar is clickable right now—tabs marked
                  with an eye icon (<Eye className="w-3 h-3 inline text-amber-400" />)
                  open in full interactive preview mode so you can inspect them before
                  upgrading.
                </p>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                    <span className="text-slate-300">Vector Context Hub</span>
                    <span
                      className={
                        activePlan.canAccessVectorHub
                          ? "text-emerald-400 font-semibold"
                          : "text-amber-300 font-semibold"
                      }
                    >
                      {activePlan.canAccessVectorHub ? "Unlocked" : "Preview Available"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                    <span className="text-slate-300">5-Stage Data &amp; CSV Cleaning</span>
                    <span
                      className={
                        activePlan.canAccessAnalytics
                          ? "text-emerald-400 font-semibold"
                          : "text-amber-300 font-semibold"
                      }
                    >
                      {activePlan.canAccessAnalytics ? "Unlocked" : "Preview Available"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                    <span className="text-slate-300">Live AI Telemetry</span>
                    <span
                      className={
                        activePlan.canAccessTelemetry
                          ? "text-emerald-400 font-semibold"
                          : "text-amber-300 font-semibold"
                      }
                    >
                      {activePlan.canAccessTelemetry ? "Unlocked" : "Preview Available"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                    <span className="text-slate-300">Embedded Logic Bridge</span>
                    <span
                      className={
                        activePlan.canAccessBridge
                          ? "text-emerald-400 font-semibold"
                          : "text-amber-300 font-semibold"
                      }
                    >
                      {activePlan.canAccessBridge ? "Unlocked" : "Preview Available"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span className="text-slate-300">Automated Alert Webhooks</span>
                    <span
                      className={
                        activePlan.canAccessWebhooks
                          ? "text-emerald-400 font-semibold"
                          : "text-amber-300 font-semibold"
                      }
                    >
                      {activePlan.canAccessWebhooks ? "Unlocked" : "Preview Available"}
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
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Click &ldquo;Open Live / Preview&rdquo; on any module below to jump
                  straight into its interactive workspace and test it firsthand.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {PLATFORM_CATALOG.map((item) => {
                  const targetSector: ActiveSector =
                    item.module === "Vector Context Hub"
                      ? "vector"
                      : item.module === "Live LLM Telemetry & FinOps"
                      ? "telemetry"
                      : item.module === "5-Stage Data & CSV Hygiene"
                      ? "analytics"
                      : item.module === "Embedded Logic Bridge"
                      ? "bridge"
                      : item.module === "Departmental API Key Vault"
                      ? "vault"
                      : "webhooks";

                  return (
                    <div
                      key={item.module}
                      className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between space-y-4"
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
                        onClick={() => handleNavigateSector(targetSector)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-cyan-300 font-semibold py-2 px-3 text-xs transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Open Interactive Workspace
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 md:p-8 space-y-6">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-purple-400">
                  How It Works
                </span>
                <h2 className="text-2xl font-bold text-white">
                  Try Everything First, Pick Only What You Need, Scale Without Lock-In
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {HOW_IT_WORKS.map((item) => (
                  <div
                    key={item.step}
                    className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-2"
                  >
                    <span className="text-xs font-mono font-bold text-emerald-400">
                      STEP {item.step}
                    </span>
                    <h3 className="text-base font-semibold text-white">{item.title}</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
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
                  5 Modular Plans — Separate Tools or All-In-One Bundles
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Activate any plan below to update your entitlement status, or preview
                  any paid workspace tab before purchasing.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                {PLANS.map((plan) => {
                  const isCurrent = plan.id === currentPlanId;
                  return (
                    <div
                      key={plan.id}
                      className={`bg-slate-900 rounded-2xl p-5 border flex flex-col justify-between space-y-5 transition ${
                        isCurrent
                          ? "border-emerald-500 ring-1 ring-emerald-500/40"
                          : "border-slate-800"
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold text-purple-300 bg-purple-500/10 border border-purple-500/25 px-2 py-0.5 rounded-full">
                            {plan.tag}
                          </span>
                          {isCurrent && (
                            <span className="text-[10px] font-mono text-emerald-400">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-white">{plan.name}</h3>
                        <p className="text-[11px] text-sky-300">{plan.audience}</p>
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-bold text-white font-mono">
                            {plan.price}
                          </span>
                          <span className="text-xs text-slate-400">{plan.cadence}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          {plan.summary}
                        </p>

                        <ul className="space-y-1.5 pt-2.5 border-t border-slate-800/80">
                          {plan.features.map((feat) => {
                            const isPreviewLine = feat.startsWith("Preview-only:");
                            return (
                              <li
                                key={feat}
                                className={`text-[11px] flex items-start gap-1.5 ${
                                  isPreviewLine ? "text-amber-300/90" : "text-slate-200"
                                }`}
                              >
                                {isPreviewLine ? (
                                  <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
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
                        className={`w-full inline-flex items-center justify-center gap-1 rounded-xl py-2 px-3 text-xs font-semibold transition cursor-pointer ${
                          isCurrent
                            ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950"
                            : "bg-slate-950 hover:bg-slate-800 border border-slate-700 text-white"
                        }`}
                      >
                        {isCurrent ? "Open Active Workspace" : `Select ${plan.name}`}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        ) : activeSector === "vector" ? (
          <div className="space-y-6">
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form
                onSubmit={handleIndexVectorDoc}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-white">
                    Index Enterprise Document
                  </h2>
                  <BookOpen className="w-4 h-4 text-cyan-400" />
                </div>
                <p className="text-xs text-slate-400">
                  Chunk, embed, and route documentation into Pinecone, pgvector, Qdrant,
                  or Weaviate through one unified gateway.
                </p>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Document Title
                  </label>
                  <input
                    type="text"
                    required
                    value={newDocTitle}
                    onChange={(e) => setNewDocTitle(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Storage Backend
                    </label>
                    <select
                      value={newDocBackend}
                      onChange={(e) =>
                        setNewDocBackend(e.target.value as VectorBackend)
                      }
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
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
                      value={newDocNamespace}
                      onChange={(e) => setNewDocNamespace(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Document Chunk Content
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={newDocContent}
                    onChange={(e) => setNewDocContent(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold py-2.5 px-4 text-xs transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Embed &amp; Index Across Gateway
                </button>
              </form>

              <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-white">
                      Unified Multi-Backend Semantic Search ({vectorSearchResults.length}{" "}
                      indexed chunks)
                    </h2>
                    <p className="text-xs text-slate-400">
                      Query across all connected vector stores simultaneously with cosine
                      similarity scoring.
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
                    placeholder="Search enterprise policies, runbooks, routing specs..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs sm:text-sm text-white placeholder:text-slate-500"
                  />
                </div>

                <div className="space-y-3">
                  {vectorSearchResults.map((hit) => (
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
                            score: {hit.similarity}
                          </span>
                          <span className="text-amber-300">{hit.latencyMs}ms</span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {hit.content}
                      </p>
                      <div className="flex items-center gap-4 text-[11px] text-slate-500">
                        <span>{hit.dimensions}d embedding</span>
                        <span>{hit.tokens} tokens</span>
                        <span>Indexed {hit.updatedAt}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        ) : activeSector === "bridge" ? (
          <div className="space-y-6">
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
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
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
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
                    value={bridgeContextLabel}
                    onChange={(e) => setBridgeContextLabel(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleEvaluateBridgeGate}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-400 hover:bg-indigo-300 text-slate-950 font-semibold py-2.5 px-3 text-xs transition cursor-pointer"
                  >
                    Evaluate Bridge Gate
                  </button>
                  <button
                    type="button"
                    onClick={handleBridgeEmitEvent}
                    disabled={bridgeSendingEvent}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-emerald-300 font-semibold py-2.5 px-3 text-xs transition cursor-pointer"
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
                      Drop-In Embedded Logic Bridge Snippet
                    </h2>
                    <p className="text-xs text-slate-400">
                      Paste into any HTML, Next.js, or external web app to bridge plan gates
                      and telemetry ingestion.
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
                        Copy Bridge Tag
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
                              onClick={() => handleToggleWebhook(rule.id, !rule.active)}
                              className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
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
                      No breaches triggered yet. Click &ldquo;Test Fire&rdquo; or ingest a
                      high-latency call in Live Telemetry to watch alerts fire.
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
          <div className="space-y-6">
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
          <div className="space-y-6">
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
                  value={analysisGoal}
                  onChange={(e) => setAnalysisGoal(e.target.value as AnalysisGoal)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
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
                  Internal Stream or External Dataset
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDataSourceMode("external_csv")}
                    className={`px-3 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                      dataSourceMode === "external_csv"
                        ? "bg-emerald-500/15 border-emerald-500 text-emerald-300"
                        : "bg-slate-950 border-slate-800 text-slate-400"
                    }`}
                  >
                    Enterprise CSV / JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => setDataSourceMode("telemetry")}
                    className={`px-3 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                      dataSourceMode === "telemetry"
                        ? "bg-emerald-500/15 border-emerald-500 text-emerald-300"
                        : "bg-slate-950 border-slate-800 text-slate-400"
                    }`}
                  >
                    Live Telemetry ({logs.length})
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <label className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-slate-200 cursor-pointer transition">
                    <Upload className="w-3.5 h-3.5 text-sky-400" />
                    Upload CSV / JSON
                    <input
                      type="file"
                      accept=".csv,.json"
                      onChange={handleCsvUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setExternalRecords(parseCsvText(SAMPLE_DIRTY_CSV));
                      setExternalDatasetName("enterprise_ai_ops_q4.csv");
                      setDataSourceMode("external_csv");
                    }}
                    className="rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-slate-300 cursor-pointer transition"
                  >
                    Load Sample
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 truncate">
                  Active Source:{" "}
                  <span className="text-slate-300 font-medium">
                    {dataSourceMode === "external_csv"
                      ? externalDatasetName
                      : "Live /api/telemetry Stream"}
                  </span>{" "}
                  ({cleaningReport.originalCount} raw rows)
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
                    onClick={() => setApplyCleaning((prev) => !prev)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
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
                <p className="text-xs text-slate-400 py-6">
                  No numeric columns available yet. Load the sample dataset or ingest live
                  telemetry calls.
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
                      Load data above to render dimensional visual analytics.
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
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-white flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-emerald-400" />
                    FinOps 90-Day Burn Simulator
                  </h2>
                  {!activePlan.canUseFinopsSim && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      PREVIEW
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400">
                  Simulate scaling traffic and routing routine prompts to lower-cost tiers.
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
                    value={dailyVolumeMultiplier}
                    onChange={(e) => setDailyVolumeMultiplier(Number(e.target.value))}
                    className="w-full accent-sky-400 cursor-pointer"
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
                    value={smartRoutingSharePct}
                    onChange={(e) => setSmartRoutingSharePct(Number(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer"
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

            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 overflow-x-auto">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-sky-400" />
                  Prepared Dataset Warehouse Table ({preparedDataset.length} rows)
                </h2>
              </div>
              {preparedDataset.length === 0 ? (
                <p className="text-xs text-slate-400">No rows in active dataset.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      {Object.keys(preparedDataset[0]).map((col) => (
                        <th key={col} className="py-2 pr-4">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {preparedDataset.slice(0, 15).map((row, rIdx) => (
                      <tr key={rIdx}>
                        {Object.keys(preparedDataset[0]).map((col) => (
                          <td key={col} className="py-2.5 pr-4 text-slate-300">
                            {row[col] === null ? (
                              <span className="text-rose-400 italic">null</span>
                            ) : (
                              String(row[col])
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        ) : (
          <div className="space-y-6">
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

            {globalSpend >= budgetCapUsd && (
              <div className="flex items-center gap-3 rounded-2xl bg-rose-500/10 border border-rose-500/40 px-4 py-3 text-xs text-rose-200">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  <strong>Budget Guardrail Alert:</strong> Cumulative spend ($
                  {globalSpend.toFixed(4)}) has reached your organization threshold ($
                  {budgetCapUsd.toFixed(2)}).
                </span>
              </div>
            )}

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
                  Avg ${totals.avgCostPerCall.toFixed(5)} / request
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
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
                  ${totals.costPer1kTokens.toFixed(5)} / 1K tokens
                </p>
              </div>
            </section>

            <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {providerSplit.map((p) => (
                <div
                  key={p.provider}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">
                      {p.provider}
                    </span>
                    <span className="text-xs font-mono text-emerald-400">
                      {p.sharePct}% share
                    </span>
                  </div>
                  <p className="text-xl font-bold text-white font-mono">
                    ${p.spendUsd.toFixed(5)}
                  </p>
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${p.sharePct}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-500">
                    {p.calls} logged request{p.calls === 1 ? "" : "s"}
                  </p>
                </div>
              ))}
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
                  <label className="block text-xs text-slate-400 mb-1">
                    Input Tokens
                  </label>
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

            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 overflow-x-auto">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-white">
                  Recent LLM Telemetry Events ({filteredLogs.length})
                </h2>
                <span className="text-xs text-slate-400">
                  Active Key: <code className="text-emerald-300">{activeIngestKey}</code>
                </span>
              </div>
              {filteredLogs.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No telemetry events match the current filter yet.
                </p>
              ) : (
                <table className="w-full text-left text-xs">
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
                    {[...filteredLogs]
                      .reverse()
                      .slice(0, 12)
                      .map((item) => (
                        <tr key={item.id}>
                          <td className="py-2.5 pr-4 text-slate-400">{item.time}</td>
                          <td className="py-2.5 pr-4 font-semibold text-white">
                            {item.provider}
                          </td>
                          <td className="py-2.5 pr-4 text-sky-300">{item.model}</td>
                          <td className="py-2.5 pr-4 text-slate-300">
                            {item.inputTokens.toLocaleString()} /{" "}
                            {item.outputTokens.toLocaleString()}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-amber-300">
                            {item.latencyMs} ms
                          </td>
                          <td className="py-2.5 font-mono text-emerald-400">
                            ${item.costUsd.toFixed(5)}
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