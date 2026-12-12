/**
 * Every Danish word a card shows. Only the three spec headings are approved; the rest are
 * proposals until Nicklas approves them.
 */

/** APPROVED (spec heading) */
export const NEEDS_YOU_HEADING = "Venter på dig";
/** APPROVED (spec heading) */
export const RUNNING_HEADING = "Kører";
/** APPROVED (spec heading) */
export const DONE_HEADING = "Færdigt siden sidst";

/** PROPOSAL */
export const PROBLEM_HEADING = "Problem";
/** PROPOSAL */
export const MAC_NOT_ANSWERING = "Macen svarer ikke. Kørsler på Macen venter, til den svarer igen.";
/** PROPOSAL */
export const STUCK = "En kørsel sidder fast.";
/** PROPOSAL */
export const NOTICE = "Noget gik galt.";

/** PROPOSAL */
export const NO_PULL_REQUEST = "Ingen pull request endnu";
/** PROPOSAL */
export const MERGE_LABEL = "Klar til merge";
/** PROPOSAL */
export const DECISION_LABEL = "Beslutning";
/** PROPOSAL */
export const YOUR_STEP_LABEL = "Dit skridt";
/** PROPOSAL */
export const OUTSIDE_RUN_LABEL = "Pull request uden kørsel";

/** PROPOSAL */
export const mergeButton = (number: number): string => `Merge ${number}`;
/** PROPOSAL */
export const OPEN_PULL_REQUEST = "Åbn PR";
/** PROPOSAL */
export const WAIT = "Vent";
/** PROPOSAL */
export const DONE = "Gjort";
/** PROPOSAL */
export const ANSWER_SELF = "Svar selv";
/** PROPOSAL */
export const RETRY = "Prøv igen";
/** PROPOSAL */
export const STOP = "Stop";
/** PROPOSAL */
export const OPEN_THREAD = "Åbn tråd";
/** PROPOSAL: the label of a decision option whose own text is empty */
export const optionFallback = (position: number): string => `Valg ${position}`;
/** PROPOSAL: the line under a capped list */
export const moreLine = (count: number): string => `Og ${count} mere.`;
/** PROPOSAL: the notification text, a heading and a count */
export const countLine = (heading: string, count: number): string => `${heading}: ${count}`;
