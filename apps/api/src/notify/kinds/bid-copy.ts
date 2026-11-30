/** A Bud amount as the app shows it (`400 kr`). Mails show it in the body, never in subject or preheader. */
export const formatBidAmount = (amountDkk: number) => `${amountDkk} kr`;

/** Bid mails (05–07) follow the e-mail switch for bids. Words approved 2026-11-30. */
export const bidFooter =
  "Du får denne mail, fordi mail om nye bud og svar er slået til. Slå fra under Notifikationer.";
