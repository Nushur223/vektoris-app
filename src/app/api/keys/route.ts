import { NextResponse } from "next/server";
import { keyStore, OrgApiKey } from "@/lib/keyStore";

export async function GET() {
  return NextResponse.json({ keys: keyStore });
}

export async function POST(req: Request) {
  let body: { label?: string; department?: string };
  try {
    body = (await req.json()) as { label?: string; department?: string };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body" },
      { status: 400 }
    );
  }

  const randomSuffix = `${Math.random().toString(36).slice(2, 7)}_${Date.now()
    .toString()
    .slice(-4)}`;
  const newKey: OrgApiKey = {
    id: `key-${Date.now()}`,
    label: String(body.label || "Team Service Key").trim(),
    department: String(body.department || "Engineering").trim(),
    key: `vk_live_${randomSuffix}`,
    createdAt: new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
    active: true,
  };

  keyStore.unshift(newKey);
  return NextResponse.json({ ok: true, apiKey: newKey, keys: keyStore }, { status: 201 });
}

export async function PATCH(req: Request) {
  let body: { id?: string; active?: boolean };
  try {
    body = (await req.json()) as { id?: string; active?: boolean };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body" },
      { status: 400 }
    );
  }

  const target = keyStore.find((k) => k.id === body.id);
  if (!target) {
    return NextResponse.json({ ok: false, error: "Key not found" }, { status: 404 });
  }

  target.active = Boolean(body.active);
  return NextResponse.json({ ok: true, keys: keyStore });
}