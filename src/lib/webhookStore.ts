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

const globalForWebhooks = globalThis as typeof globalThis & {
  __vektorisWebhookRules?: WebhookRule[];
  __vektorisWebhookEvents?: WebhookEventLog[];
};

export const webhookRules: WebhookRule[] =
  globalForWebhooks.__vektorisWebhookRules ?? [
    {
      id: "wh-default-sla",
      name: "P95 Latency SLA Guard",
      targetUrl: "https://hooks.slack.com/services/T000/B000/VEKTORIS_DEMO",
      triggerType: "latency_sla",
      thresholdValue: 750,
      active: true,
    },
  ];

export const webhookEvents: WebhookEventLog[] =
  globalForWebhooks.__vektorisWebhookEvents ?? [];

globalForWebhooks.__vektorisWebhookRules = webhookRules;
globalForWebhooks.__vektorisWebhookEvents = webhookEvents;

export async function evaluateAndDispatchWebhooks(context: {
  provider: string;
  model: string;
  latencyMs: number;
  costUsd: number;
  cumulativeSpendUsd: number;
}) {
  const timeLabel = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  for (const rule of webhookRules) {
    if (!rule.active) continue;

    let breached = false;
    let summary = "";

    if (
      rule.triggerType === "latency_sla" &&
      context.latencyMs > rule.thresholdValue
    ) {
      breached = true;
      summary = `SLA Breach: ${context.model} (${context.provider}) took ${context.latencyMs}ms > ${rule.thresholdValue}ms limit.`;
    } else if (
      rule.triggerType === "spend_cap" &&
      context.cumulativeSpendUsd >= rule.thresholdValue
    ) {
      breached = true;
      summary = `Spend Alert: Cumulative burn $${context.cumulativeSpendUsd.toFixed(
        4
      )} crossed $${rule.thresholdValue.toFixed(2)} cap.`;
    } else if (
      rule.triggerType === "any_anomaly" &&
      (context.latencyMs > rule.thresholdValue || context.costUsd > 0.02)
    ) {
      breached = true;
      summary = `Anomaly Detected: ${context.model} spike (${context.latencyMs}ms, $${context.costUsd.toFixed(
        5
      )}).`;
    }

    if (!breached) continue;

    let deliveryStatus: "dispatched" | "simulated" | "failed" = "simulated";
    const isDemoPlaceholder = rule.targetUrl.includes("VEKTORIS_DEMO");

    if (!isDemoPlaceholder && rule.targetUrl.startsWith("http")) {
      try {
        const res = await fetch(rule.targetUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: `[VEKTORIS ALERT] ${summary}`,
            source: "Vektoris Observability Engine",
            rule: rule.name,
            metrics: context,
          }),
        });
        deliveryStatus = res.ok ? "dispatched" : "failed";
      } catch {
        deliveryStatus = "failed";
      }
    }

    webhookEvents.unshift({
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      time: timeLabel,
      ruleName: rule.name,
      triggerType: rule.triggerType,
      summary,
      deliveryStatus,
    });

    if (webhookEvents.length > 30) {
      webhookEvents.pop();
    }
  }
}