import { isJerseyCondition, type JerseyCondition } from "@kit/domain";
import { z } from "zod";

/** A whole number 1–10; the stored value of UserJersey.condition. */
export const jerseyConditionSchema = z
  .number()
  .refine((value): value is JerseyCondition => isJerseyCondition(value), {
    message: "condition must be a whole number from 1 to 10",
  });
