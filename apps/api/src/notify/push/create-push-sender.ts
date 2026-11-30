import { ExpoPushSender } from "./expo-push.adapter.js";
import type { PushSender } from "./push-sender.adapter.js";
import { RecordingPushSender } from "./recording-push.adapter.js";

export function createPushSender(): PushSender {
  if (process.env.PUSH_ADAPTER === "expo") {
    return new ExpoPushSender();
  }
  return new RecordingPushSender();
}
