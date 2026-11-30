import {
  ANALYSING_CAPTION,
  ANALYSING_FILL_SELF_LABEL,
  ANALYSING_TITLE,
} from "@/first-session/analysing-copy";
import {
  VISION_FAILED_BODY,
  VISION_FAILED_FILL_SELF_LABEL,
  VISION_FAILED_TITLE,
  VISION_FAILED_TRY_ANOTHER_LABEL,
} from "@/first-session/vision-failed-copy";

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
      title: VISION_FAILED_TITLE,
      body: VISION_FAILED_BODY,
      scanning: false,
      actions: [
        { id: "fill-self", label: VISION_FAILED_FILL_SELF_LABEL, variant: "primary" },
        { id: "try-another", label: VISION_FAILED_TRY_ANOTHER_LABEL, variant: "secondary" },
      ],
    };
  }
  return {
    title: ANALYSING_TITLE,
    body: ANALYSING_CAPTION,
    scanning: true,
    actions: [{ id: "fill-self", label: ANALYSING_FILL_SELF_LABEL, variant: "text" }],
  };
}
