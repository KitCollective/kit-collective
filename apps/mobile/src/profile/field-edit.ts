import { type HandleAvailabilityResponse, handleSchema } from "@kit/api-contract";
import { PROFILE_COPY } from "./profile-copy";

/** One field open in a sheet. A failed save never touches `value`. */
export type FieldEdit = {
  value: string;
  problem: "failed" | "taken" | null;
};

export const ABOUT_MAX_LENGTH = 500;

export const openEdit = (value: string): FieldEdit => ({ value, problem: null });

export const typeEdit = (_previous: FieldEdit, value: string): FieldEdit => ({
  value,
  problem: null,
});

export type SaveResult = { saved: true } | { saved: false; edit: FieldEdit };

/** `isTaken` asks again after a failure, so a name someone else just took says so. */
export async function saveEdit(
  edit: FieldEdit,
  actions: { save: () => Promise<unknown>; isTaken?: () => Promise<boolean> },
): Promise<SaveResult> {
  try {
    await actions.save();
    return { saved: true };
  } catch {
    const taken = await actions.isTaken?.().catch(() => false);
    return { saved: false, edit: { value: edit.value, problem: taken ? "taken" : "failed" } };
  }
}

export type SheetFieldView = {
  error?: string;
  confirmation?: string;
  buttonLabel: string;
  canSave: boolean;
};

/** `availability` is the server's last answer; it counts only for the name now typed. */
export function usernameSheet(
  edit: FieldEdit,
  current: string,
  availability: HandleAvailabilityResponse | null,
): SheetFieldView {
  const buttonLabel = edit.problem === "failed" ? PROFILE_COPY.retry : PROFILE_COPY.save;
  const answer = availability?.handle === edit.value ? availability.status : null;

  if (edit.problem === "taken" || answer === "taken") {
    return { error: PROFILE_COPY.taken, buttonLabel, canSave: false };
  }
  if (edit.value !== current && !handleSchema.safeParse(edit.value).success) {
    return { error: PROFILE_COPY.usernameRule, buttonLabel, canSave: false };
  }
  const canSave = edit.value === current || answer === "available";
  if (edit.problem === "failed") {
    return { error: PROFILE_COPY.saveFailed, buttonLabel, canSave };
  }
  return {
    confirmation: answer === "available" ? PROFILE_COPY.free : undefined,
    buttonLabel,
    canSave,
  };
}

export function aboutSheet(edit: FieldEdit): SheetFieldView & { counter: string } {
  const failed = edit.problem !== null;
  return {
    error: failed ? PROFILE_COPY.saveFailed : undefined,
    buttonLabel: failed ? PROFILE_COPY.retry : PROFILE_COPY.save,
    canSave: true,
    counter: `${edit.value.length} af ${ABOUT_MAX_LENGTH}`,
  };
}
