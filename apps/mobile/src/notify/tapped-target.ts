import { pushDataSchema } from "@kit/api-contract";

/** Where a tapped notification leads, or null when its data names nothing this app opens. */
export function tappedTarget(data: unknown): { sessionId: string } | null {
  const parsed = pushDataSchema.safeParse(data);
  return parsed.success ? { sessionId: parsed.data.sessionId } : null;
}
