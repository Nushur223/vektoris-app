(function () {
  if (typeof window === "undefined") return;

  const PLAN_CAPS = {
    "csv-solo": {
      telemetry: false,
      csvCleaner: true,
      logicBridge: false,
      webhooks: false,
      maxKeys: 1,
    },
    "ai-pulse": {
      telemetry: true,
      csvCleaner: false,
      logicBridge: true,
      webhooks: false,
      maxKeys: 3,
    },
    "growth-ops": {
      telemetry: true,
      csvCleaner: true,
      logicBridge: true,
      webhooks: false,
      maxKeys: 10,
    },
    "enterprise-grid": {
      telemetry: true,
      csvCleaner: true,
      logicBridge: true,
      webhooks: true,
      maxKeys: 999,
    },
  };

  function resolvePlan(planId) {
    return PLAN_CAPS[planId] ? planId : "csv-solo";
  }

  function cleanRows(rows) {
    if (!Array.isArray(rows) || rows.length === 0) {
      return { cleaned: [], duplicatesRemoved: 0, nullsFilled: 0 };
    }
    const keys = Object.keys(rows[0]);
    const medians = {};
    for (const k of keys) {
      const nums = rows
        .map((r) => r[k])
        .filter((v) => typeof v === "number" && !Number.isNaN(v))
        .sort((a, b) => a - b);
      if (nums.length > 0) {
        medians[k] = nums[Math.floor(nums.length / 2)];
      }
    }

    const seen = new Set();
    let duplicatesRemoved = 0;
    let nullsFilled = 0;
    const cleaned = [];

    for (const row of rows) {
      const sig = JSON.stringify(row);
      if (seen.has(sig)) {
        duplicatesRemoved += 1;
        continue;
      }
      seen.add(sig);

      const copy = { ...row };
      for (const k of keys) {
        if (copy[k] === null || copy[k] === undefined || copy[k] === "") {
          copy[k] = k in medians ? medians[k] : "Unknown";
          nullsFilled += 1;
        }
      }
      cleaned.push(copy);
    }

    return { cleaned, duplicatesRemoved, nullsFilled };
  }

  function createBridge(initialConfig) {
    let config = Object.assign(
      {
        apiKey: "vk_live_demo_9912",
        plan: "csv-solo",
        endpoint: "",
      },
      initialConfig || {}
    );
    config.plan = resolvePlan(config.plan);

    return {
      setPlan(nextPlan) {
        config.plan = resolvePlan(nextPlan);
        return config.plan;
      },
      getCapabilities() {
        return { plan: config.plan, ...PLAN_CAPS[config.plan] };
      },
      evaluateGate(ruleName, context) {
        const caps = PLAN_CAPS[config.plan];
        const allowed = Boolean(caps[ruleName]);
        return {
          allowed,
          plan: config.plan,
          rule: ruleName,
          context: context || null,
          reason: allowed
            ? "Allowed by active plan"
            : "Locked on " + config.plan + " — upgrade to unlock " + ruleName,
        };
      },
      cleanDataset(rows) {
        const caps = PLAN_CAPS[config.plan];
        if (!caps.csvCleaner) {
          return {
            ok: false,
            error: "CSV & Data Hygiene is locked on " + config.plan,
          };
        }
        return Object.assign({ ok: true }, cleanRows(rows));
      },
      async trackEvent(payload) {
        const caps = PLAN_CAPS[config.plan];
        if (!caps.telemetry && !caps.logicBridge) {
          return {
            ok: false,
            blocked: true,
            reason: "Telemetry & Embedded Logic Bridge require AI Pulse, Growth Ops, or Enterprise Grid.",
          };
        }
        const baseUrl = config.endpoint || window.location.origin;
        const res = await fetch(baseUrl + "/api/telemetry", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-vektoris-key": config.apiKey,
          },
          body: JSON.stringify(payload || {}),
        });
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, data };
      },
    };
  }

  const currentScript = document.currentScript;
  const bootPlan = currentScript?.getAttribute("data-plan") || "csv-solo";
  const bootKey = currentScript?.getAttribute("data-key") || "vk_live_demo_9912";
  const bootEndpoint = currentScript?.getAttribute("data-endpoint") || "";

  const defaultInstance = createBridge({
    plan: bootPlan,
    apiKey: bootKey,
    endpoint: bootEndpoint,
  });

  window.VektorisBridge = Object.assign(defaultInstance, {
    create: createBridge,
    plans: PLAN_CAPS,
  });
})();
