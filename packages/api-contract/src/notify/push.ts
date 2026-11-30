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

/** What a tapped notification carries, so the app can open the right place. */
export const pushDataSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("sorting-done"), sessionId: z.string().uuid() }).strict(),
]);

export type PushData = z.infer<typeof pushDataSchema>;
