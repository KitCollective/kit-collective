/** Quick reasons for moderation actions, decided by Nicklas 2026-12-04 (ticket 42). */
export const QUICK_REASONS = {
  hide: ["Not the Collector's own photo", "Offensive content", "Spam or advertising"],
  suspend: ["Repeated reports", "Harassment in Conversations", "Fake deals"],
  closeReport: ["Nothing against the rules", "Dealt with", "Duplicate report"],
} as const;
