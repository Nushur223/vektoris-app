export interface OrgApiKey {
  id: string;
  label: string;
  department: string;
  key: string;
  createdAt: string;
  active: boolean;
}

const DEFAULT_KEY = process.env.VEKTORIS_INGEST_KEY || "vk_live_demo_9912";

const globalForKeys = globalThis as typeof globalThis & {
  __vektorisApiKeys?: OrgApiKey[];
};

export const keyStore: OrgApiKey[] =
  globalForKeys.__vektorisApiKeys ?? [
    {
      id: "key-default-core",
      label: "Primary Production Key",
      department: "Platform Engineering",
      key: DEFAULT_KEY,
      createdAt: "Core Workspace",
      active: true,
    },
  ];

globalForKeys.__vektorisApiKeys = keyStore;

export function getActiveKeyValues(): Set<string> {
  const activeSet = new Set<string>([DEFAULT_KEY]);
  for (const item of keyStore) {
    if (item.active && item.key) {
      activeSet.add(item.key);
    }
  }
  return activeSet;
}