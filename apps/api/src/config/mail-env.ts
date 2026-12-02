/**
 * The address replies to a transactional mail go to. Optional: when `MAIL_REPLY_TO` is unset the
 * mail carries no Reply-To and no support line, so no address is ever invented in code.
 * A malformed value is refused with a clear error rather than sent as a broken header.
 */
const ADDRESS = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;

export function mailReplyTo(): string | undefined {
  const raw = process.env.MAIL_REPLY_TO?.trim();
  if (!raw) {
    return undefined;
  }
  if (!ADDRESS.test(raw)) {
    throw new Error("MAIL_REPLY_TO must be an e-mail address such as name@example.com.");
  }
  return raw;
}
