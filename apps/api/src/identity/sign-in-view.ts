import { isIPv4, isIPv6 } from "node:net";

/**
 * An address as Staff may see it (ticket 49): an IPv4 address without its last part, an IPv6
 * address with only its first three groups. The full address never leaves the API.
 */
export function maskAddress(address: string | null): string | null {
  if (!address) {
    return null;
  }
  const mapped = address.toLowerCase().startsWith("::ffff:") ? address.slice(7) : address;
  if (isIPv4(mapped)) {
    return `${mapped.split(".").slice(0, 3).join(".")}.x`;
  }
  if (isIPv6(address)) {
    const [head = ""] = address.toLowerCase().split("::");
    const groups = head.split(":").filter(Boolean).slice(0, 3);
    return `${groups.length > 0 ? groups.join(":") : "0"}::x`;
  }
  return null;
}

/** The first platform a user agent names, in this order, as Staff reads it. */
const PLATFORMS: readonly [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android|okhttp/i, "Android"],
  [/CFNetwork|Darwin/, "iOS"],
  [/Macintosh|Mac OS X/, "Mac"],
  [/Windows/, "Windows"],
  [/Linux/, "Linux"],
];

/** The device of a sign-in: the platform its user agent names, or null when it names none. */
export function deviceOf(userAgent: string | null): string | null {
  if (!userAgent) {
    return null;
  }
  return PLATFORMS.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;
}
