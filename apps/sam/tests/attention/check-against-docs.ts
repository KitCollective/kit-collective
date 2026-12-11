/**
 * Compares the attention triggers the code carries with the list `WORKFLOW.md` documents, in both
 * directions, phrase by phrase (sam-03). The list is the sentence that starts with "The triggers: "
 * and ends at the first full stop followed by a space outside parentheses; its items are separated
 * by "; " outside parentheses.
 */

const LIST_START = "The triggers: ";

export interface DocsDrift {
  /** Why the list could not be read; null when it could. */
  readonly problem: string | null;
  /** Items of the documented list, in their order. */
  readonly documented: readonly string[];
  /** Documented but not carried by the code. */
  readonly missingInCode: readonly string[];
  /** Carried by the code but not documented. */
  readonly missingInDocs: readonly string[];
}

/** The items of the documented trigger list, or a problem. */
function readDocumentedTriggers(workflowText: string): {
  items: string[];
  problem: string | null;
} {
  const first = workflowText.indexOf(LIST_START);
  if (first === -1) return { items: [], problem: `no sentence starting "${LIST_START}"` };
  if (workflowText.indexOf(LIST_START, first + 1) !== -1) {
    return { items: [], problem: `"${LIST_START}" appears more than once` };
  }
  const items: string[] = [];
  let depth = 0;
  let current = "";
  const text = workflowText.slice(first + LIST_START.length);
  for (let i = 0; i < text.length; i += 1) {
    const char = text.charAt(i);
    const next = text[i + 1];
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (depth === 0 && char === ";" && next === " ") {
      items.push(current.trim());
      current = "";
      i += 1;
      continue;
    } else if (depth === 0 && char === "." && (next === undefined || /\s/.test(next))) {
      items.push(current.trim());
      return { items, problem: null };
    }
    current += char;
  }
  return { items: [], problem: "the trigger list never ends with a full stop" };
}

/** The drift between the documented list and the phrases the code carries. */
export function checkAgainstDocs(
  workflowText: string,
  triggers: readonly { readonly phrase: string }[],
): DocsDrift {
  const read = readDocumentedTriggers(workflowText);
  const coded = triggers.map((trigger) => trigger.phrase);
  return {
    problem: read.problem,
    documented: read.items,
    missingInCode: read.items.filter((item) => !coded.includes(item)),
    missingInDocs: coded.filter((phrase) => !read.items.includes(phrase)),
  };
}
