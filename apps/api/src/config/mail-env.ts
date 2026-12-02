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

/**
 * What the SES mailer cannot send without. Checked at startup. Credentials are not read here: the
 * AWS SDK takes them from its standard environment chain.
 */
export function requireSesEnv(): { from: string; region: string } {
  const from = process.env.SES_FROM?.trim();
  const region = process.env.AWS_REGION?.trim();
  if (!from || !region) {
    const missing = [!from && "SES_FROM", !region && "AWS_REGION"].filter(Boolean).join(" and ");
    throw new Error(`${missing} must be set when MAILER_ADAPTER=ses.`);
  }
  return { from, region };
}
