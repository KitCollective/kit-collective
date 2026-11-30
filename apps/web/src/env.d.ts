interface ImportMetaEnv {
  /** Where the waitlist form posts `{ email, source }` as JSON. Empty until a backend is chosen. */
  readonly PUBLIC_WAITLIST_ENDPOINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
