import { copy } from "@/locales";

export type HelpQuestion = { id: string; question: string; answer: string };

export function helpQuestions(platform: string): HelpQuestion[] {
  const store = platform === "android" ? copy.settings.googlePlay : copy.settings.appStore;
  const { questions } = copy.settings.help;
  return [
    { id: "visible", ...questions.visible },
    { id: "bids", ...questions.bids },
    { id: "block", ...questions.block },
    { id: "messages", ...questions.messages },
    {
      id: "subscription",
      question: questions.subscription.question,
      answer: questions.subscription.answer(store),
    },
  ];
}

export type HelpContact = {
  id: "write" | "report";
  label: string;
  url: string;
  variant: "primary" | "secondary";
};

/** Both ways in are mail. Without a support address there is none. */
export function helpContact(email: string | null): HelpContact[] {
  if (!email) {
    return [];
  }
  const { write, report, bugSubject } = copy.settings.help;
  return [
    { id: "write", label: write, url: `mailto:${email}`, variant: "primary" },
    {
      id: "report",
      label: report,
      url: `mailto:${email}?subject=${encodeURIComponent(bugSubject)}`,
      variant: "secondary",
    },
  ];
}
