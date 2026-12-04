export const auth = {
  throttleBanner: "For mange forsøg. Vent et øjeblik og prøv igen.",
  social: {
    notConfigured: "Social login er ikke konfigureret",
    failed: "Kunne ikke logge ind",
  },
  // Proposal (ticket 29), not in the design lock: Nicklas approves the words.
  suspended: {
    title: "Din konto er suspenderet",
    message: (supportEmail: string | null): string =>
      supportEmail
        ? `Du kan ikke logge ind lige nu. Skriv til ${supportEmail}, hvis du har spørgsmål.`
        : "Du kan ikke logge ind lige nu. Kontakt KitCollective, hvis du har spørgsmål.",
  },
  restoreFailed: {
    message: "Kunne ikke få forbindelse. Prøv igen.",
    retry: "Prøv igen",
  },
};
