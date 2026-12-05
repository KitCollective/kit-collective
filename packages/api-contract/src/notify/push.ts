import { z } from "zod";

/** The address Expo's push service hands out for one installed app on one device. */
export const pushTokenSchema = z
  .string()
  .max(200)
  .regex(/^Expo(nent)?PushToken\[[^\]\s]+\]$/);

export const pushDeviceRegisterSchema = z
  .object({ token: pushTokenSchema, platform: z.enum(["ios", "android"]) })
  .strict();

export type PushDeviceRegister = z.infer<typeof pushDeviceRegisterSchema>;

export const pushDeviceUnregisterSchema = z.object({ token: pushTokenSchema }).strict();

export type PushDeviceUnregister = z.infer<typeof pushDeviceUnregisterSchema>;

const id = z.string().uuid();

/** What a tapped notification carries: the place it opens (docs/push-notifications.md). */
export const pushDataSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("sorting-done"), sessionId: id }).strict(),
  /** Every stack of an upload-first add is read: opens the capture session at its rows. */
  z.object({ type: z.literal("jerseys-ready"), sessionId: id }).strict(),
  z
    .object({ type: z.literal("conversation"), conversationId: id, messageId: id.optional() })
    .strict(),
  z.object({ type: z.literal("jersey"), jerseyId: id }).strict(),
  z.object({ type: z.literal("send-bid"), jerseyId: id }).strict(),
]);

export type PushData = z.infer<typeof pushDataSchema>;
