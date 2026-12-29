// The one HTTP client for Meta's Instagram API, shared by the webhook (via client.ts) and the CLI scripts.
//
// Host/version: apps created with "Unified login" (all new Meta apps) call graph.facebook.com with a version;
// legacy "Instagram login" apps call graph.instagram.com. Both are configurable via IG_GRAPH_HOST / IG_API_VERSION.

export function graphBase(): string {
  const host = process.env.IG_GRAPH_HOST || "graph.facebook.com";
  const version = process.env.IG_API_VERSION || (host === "graph.facebook.com" ? "v27.0" : "");
  return `https://${host}${version ? `/${version}` : ""}`;
}

export class GraphError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    readonly body: string,
  ) {
    super(`Instagram API ${status} on ${path}: ${body.slice(0, 400)}`);
    this.name = "GraphError";
  }
}

/** Authenticated JSON request. Always real: callers that must respect IG_MODE go through client.ts. */
export async function graphRequest<T = Record<string, unknown>>(path: string, init: RequestInit = {}): Promise<T> {
  const token = process.env.INSTAGRAM_ACCESS_TOKEN;
  if (!token) throw new Error("INSTAGRAM_ACCESS_TOKEN is not set");
  const res = await fetch(`${graphBase()}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    signal: init.signal ?? AbortSignal.timeout(20_000),
  });
  const body = await res.text();
  if (!res.ok) throw new GraphError(res.status, `${init.method ?? "GET"} ${path.split("?")[0]}`, body);
  return (body ? JSON.parse(body) : {}) as T;
}
