import { NextRequest, NextResponse } from "next/server";
import {
  computeRealEmbedding,
  cosineSimilarity,
  getStore,
  saveStore,
  VectorBackend,
  VectorDocRecord,
} from "@/lib/vektorisStore";

export async function GET(req: NextRequest) {
  const t0 = performance.now();
  const store = await getStore();
  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q") ?? "").trim();
  const backend = (searchParams.get("backend") ?? "ALL").trim();

  const candidates = store.vectors.filter(
    (doc) => backend === "ALL" || doc.backend === backend
  );

  if (!query) {
    const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
    return NextResponse.json({
      results: candidates.map(({ embedding: _emb, ...rest }) => ({
        ...rest,
        similarity: 1,
        latencyMs: elapsedMs,
      })),
      queryLatencyMs: elapsedMs,
    });
  }

  const { embedding: queryVec, source } = await computeRealEmbedding(query);
  const elapsedMs = Math.max(1, Math.round(performance.now() - t0));

  const ranked = candidates
    .map((doc) => {
      const similarity = cosineSimilarity(queryVec, doc.embedding);
      const { embedding: _emb, ...rest } = doc;
      return {
        ...rest,
        similarity,
        latencyMs: elapsedMs,
        queryEmbeddingSource: source,
      };
    })
    .sort((a, b) => b.similarity - a.similarity);

  return NextResponse.json({
    results: ranked,
    queryLatencyMs: elapsedMs,
    embeddingSource: source,
  });
}

export async function POST(req: NextRequest) {
  const t0 = performance.now();
  const body = await req.json();
  const title = String(body.title ?? "").trim();
  const content = String(body.content ?? "").trim();
  const backend = (body.backend ?? "Pinecone") as VectorBackend;
  const namespace = String(body.namespace ?? "enterprise-docs").trim() || "default";

  if (!title || !content) {
    return NextResponse.json(
      { error: "Title and content are required." },
      { status: 400 }
    );
  }

  const { embedding, source } = await computeRealEmbedding(`${title}\n${content}`);
  const approxTokens = Math.max(1, Math.round(content.split(/\s+/).length * 1.33));

  const newDoc: VectorDocRecord = {
    id: `vec_${Date.now()}`,
    title,
    backend,
    namespace,
    dimensions: embedding.length,
    tokens: approxTokens,
    content,
    embedding,
    embeddingSource: source,
    updatedAt: new Date().toISOString(),
  };

  const store = await getStore();
  store.vectors = [newDoc, ...store.vectors];
  await saveStore(store);

  const indexLatencyMs = Math.max(1, Math.round(performance.now() - t0));
  const { embedding: _emb, ...safeDoc } = newDoc;
  return NextResponse.json({
    document: safeDoc,
    indexLatencyMs,
  });
}
