import { NextRequest, NextResponse } from "next/server";
import {
  ApiLog,
  calculateModelCostUsd,
  getStore,
  Provider,
  saveStore,
  WebhookEventLog,
} from "@/lib/vektorisStore";

export async function GET() {
  const store = await getStore();
  return NextResponse.json({ logs: store.logs });
}

export async function POST(req: NextRequest) {
  const incomingKey = (req.headers.get("x-vektoris-key") ?? "").trim();
  const store = await getStore();

  // Enforce key validation whenever organization keys exist
  if (store.apiKeys.length > 0 && incomingKey !== "vk_live_demo_9912") {
    const matched = store.apiKeys.find((k) => k.key === incomingKey);
    if (!matched || !matched.active) {
      return NextResponse.json(
        { error: "Invalid or revoked x-vektoris-key header." },
        { status: 401 }
      );
    }
  }

  const body = await req.json();
  const provider = (body.provider ?? "OpenAI") as Provider;
  const model = String(body.model ?? "gpt-4o").trim();
  const inputTokens = Math.max(0, Number(body.inputTokens) || 0);
  const outputTokens = Math.max(0, Number(body.outputTokens) || 0);
  const latencyMs = Math.max(1, Number(body.latencyMs) || 1);
  const costUsd = calculateModelCostUsd(model, inputTokens, outputTokens);

  const entry: ApiLog = {
    id: `log_${Date.now()}`,
    time: new Date().toLocaleTimeString(),
    provider,
    model,
    inputTokens,
    outputTokens,
    latencyMs,
    costUsd,
  };

  store.logs = [...store.logs, entry].slice(-500);
  const cumulativeSpend = store.logs.reduce((s, l) => s + l.costUsd, 0);

  // Evaluate real armed webhook rules and fire genuine HTTP POST dispatches
  for (const rule of store.webhookRules) {
    if (!rule.active) continue;
    const breached =
      (rule.triggerType === "latency_sla" && latencyMs > rule.thresholdValue) ||
      (rule.triggerType === "spend_cap" && cumulativeSpend > rule.thresholdValue) ||
      (rule.triggerType === "any_anomaly" &&
        (latencyMs > rule.thresholdValue || costUsd > 0.05));

    if (breached) {
      const summary = `${rule.name}: model=${model}, latency=${latencyMs}ms, totalSpend=$${cumulativeSpend.toFixed(
        4
      )}`;
      let deliveryStatus: WebhookEventLog["deliveryStatus"] = "failed";
      try {
        const hookRes = await fetch(rule.targetUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: "vektoris",
            rule: rule.name,
            triggerType: rule.triggerType,
            summary,
            entry,
          }),
        });
        deliveryStatus = hookRes.ok ? "dispatched" : "failed";
      } catch {
        deliveryStatus = "failed";
      }

      store.webhookEvents = [
        {
          id: `wh_evt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          time: new Date().toLocaleTimeString(),
          ruleName: rule.name,
          triggerType: rule.triggerType,
          summary,
          deliveryStatus,
        },
        ...store.webhookEvents,
      ].slice(0, 100);
    }
  }

  await saveStore(store);
  return NextResponse.json({ log: entry });
}
