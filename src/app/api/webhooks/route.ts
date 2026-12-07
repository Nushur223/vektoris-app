import { NextResponse } from "next/server";
import {
  evaluateAndDispatchWebhooks,
  webhookEvents,
  WebhookRule,
  webhookRules,
} from "@/lib/webhookStore";

export async function GET() {
  return NextResponse.json({ rules: webhookRules, events: webhookEvents });
}

export async function POST(req: Request) {
  let body: {
    action?: "create" | "test";
    name?: string;
    targetUrl?: string;
    triggerType?: WebhookRule["triggerType"];
    thresholdValue?: number;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  if (body.action === "test") {
    await evaluateAndDispatchWebhooks({
      provider: "Anthropic",
      model: "claude-3-5-sonnet",
      latencyMs: 1420,
      costUsd: 0.035,
      cumulativeSpendUsd: 1.25,
    });
    return NextResponse.json({ ok: true, rules: webhookRules, events: webhookEvents });
  }

  const newRule: WebhookRule = {
    id: `wh-${Date.now()}`,
    name: String(body.name || "Enterprise Anomaly Alert").trim(),
    targetUrl: String(
      body.targetUrl || "https://hooks.slack.com/services/T000/B000/VEKTORIS_DEMO"
    ).trim(),
    triggerType:
      body.triggerType === "spend_cap" || body.triggerType === "any_anomaly"
        ? body.triggerType
        : "latency_sla",
    thresholdValue: Math.max(0.01, Number(body.thresholdValue) || 700),
    active: true,
  };

  webhookRules.unshift(newRule);
  return NextResponse.json(
    { ok: true, rule: newRule, rules: webhookRules, events: webhookEvents },
    { status: 201 }
  );
}

export async function PATCH(req: Request) {
  let body: { id?: string; active?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const target = webhookRules.find((r) => r.id === body.id);
  if (!target) {
    return NextResponse.json({ ok: false, error: "Rule not found" }, { status: 404 });
  }

  target.active = Boolean(body.active);
  return NextResponse.json({ ok: true, rules: webhookRules, events: webhookEvents });
}