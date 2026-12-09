import { NextRequest, NextResponse } from "next/server";
import { getStore, saveStore, WebhookRule } from "@/lib/vektorisStore";

export async function GET() {
  const store = await getStore();
  return NextResponse.json({
    rules: store.webhookRules,
    events: store.webhookEvents,
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const action = String(body.action ?? "create");
  const store = await getStore();

  if (action === "test") {
    const activeRules = store.webhookRules.filter((r) => r.active);
    for (const rule of activeRules) {
      let deliveryStatus: "dispatched" | "failed" = "failed";
      try {
        const res = await fetch(rule.targetUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: "vektoris",
            event: "live_verification_ping",
            rule: rule.name,
            timestamp: new Date().toISOString(),
          }),
        });
        deliveryStatus = res.ok ? "dispatched" : "failed";
      } catch {
        deliveryStatus = "failed";
      }

      store.webhookEvents = [
        {
          id: `wh_test_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          time: new Date().toLocaleTimeString(),
          ruleName: rule.name,
          triggerType: rule.triggerType,
          summary: `Live HTTP POST verification ping to ${rule.targetUrl}`,
          deliveryStatus,
        },
        ...store.webhookEvents,
      ].slice(0, 100);
    }

    await saveStore(store);
    return NextResponse.json({
      rules: store.webhookRules,
      events: store.webhookEvents,
    });
  }

  const rule: WebhookRule = {
    id: `wh_${Date.now()}`,
    name: String(body.name ?? "Alert Rule").trim(),
    targetUrl: String(body.targetUrl ?? "").trim(),
    triggerType: (body.triggerType ?? "latency_sla") as WebhookRule["triggerType"],
    thresholdValue: Number(body.thresholdValue) || 500,
    active: true,
  };

  store.webhookRules = [rule, ...store.webhookRules];
  await saveStore(store);

  return NextResponse.json({
    rules: store.webhookRules,
    events: store.webhookEvents,
  });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const id = String(body.id ?? "");
  const active = Boolean(body.active);

  const store = await getStore();
  store.webhookRules = store.webhookRules.map((r) =>
    r.id === id ? { ...r, active } : r
  );
  await saveStore(store);

  return NextResponse.json({
    rules: store.webhookRules,
    events: store.webhookEvents,
  });
}
