import { copy } from "@/locales";

export type AnalysisStatus = "reading" | "failed";

export type AnalysisAction = {
  id: "fill-self" | "try-another";
  label: string;
  variant: "primary" | "secondary" | "text";
};

export type AnalysisState = {
  title: string;
  body: string;
  scanning: boolean;
  actions: AnalysisAction[];
};

/** What the own-photo screen says and offers while Vision reads, and when it cannot. */
export function analysisState(status: AnalysisStatus): AnalysisState {
  if (status === "failed") {
    return {
      title: copy.firstSession.visionFailed.title,
      body: copy.firstSession.visionFailed.body,
      scanning: false,
      actions: [
        { id: "fill-self", label: copy.firstSession.visionFailed.fillSelf, variant: "primary" },
        {
          id: "try-another",
          label: copy.firstSession.visionFailed.tryAnother,
          variant: "secondary",
        },
      ],
    };
  }
  return {
    title: copy.firstSession.analysing.title,
    body: copy.firstSession.analysing.caption,
    scanning: true,
    actions: [{ id: "fill-self", label: copy.firstSession.analysing.fillSelf, variant: "text" }],
  };
}
