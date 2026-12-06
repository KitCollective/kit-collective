import { suspendedNotice } from "@/auth/suspended-session";
import { SUPPORT_EMAIL } from "@/links/legal-links";
import { Banner } from "@/ui";

/** Why a sign-in was refused for a suspended account, and how to reach KitCollective. */
export function SuspendedBanner() {
  const notice = suspendedNotice(SUPPORT_EMAIL);
  return <Banner title={notice.title} message={notice.message} testID="auth-suspended" />;
}
