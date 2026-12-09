import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getStore, OrgApiKey, saveStore } from "@/lib/vektorisStore";

export async function GET() {
  const store = await getStore();
  return NextResponse.json({ keys: store.apiKeys });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const label = String(body.label ?? "Production Key").trim();
  const department = String(body.department ?? "Engineering").trim();

  const generatedToken = `vk_live_${crypto.randomBytes(12).toString("hex")}`;
  const newKey: OrgApiKey = {
    id: `key_${Date.now()}`,
    label,
    department,
    key: generatedToken,
    createdAt: new Date().toISOString(),
    active: true,
  };

  const store = await getStore();
  store.apiKeys = [newKey, ...store.apiKeys];
  await saveStore(store);

  return NextResponse.json({ apiKey: newKey, keys: store.apiKeys });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const id = String(body.id ?? "");
  const active = Boolean(body.active);

  const store = await getStore();
  store.apiKeys = store.apiKeys.map((k) => (k.id === id ? { ...k, active } : k));
  await saveStore(store);

  return NextResponse.json({ keys: store.apiKeys });
}
