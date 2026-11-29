/** RR-420 · the Modelltest payload marker, without the content file (so scoring and the routes do not load 1.3 MB of JSON). */
export const MT_FORMAT = "goethe-modelltest-v1" as const;
export const MT_TOPIC = "modelltest";

export function isModelltest(payload: unknown): payload is import("./content").MtPayload {
  return !!payload && typeof payload === "object" && (payload as { format?: unknown }).format === MT_FORMAT;
}
