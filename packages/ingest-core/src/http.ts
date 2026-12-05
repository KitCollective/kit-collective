/** The slice of fetch the ingest uses, so a caller or a test can hand in its own. */
export type FetchLike = (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal },
) => Promise<{ status: number; ok: boolean; json(): Promise<unknown>; text(): Promise<string> }>;

/** Global fetch adapted to FetchLike without a type cast. */
export const defaultFetch: FetchLike = (input, init) => fetch(input, init);
