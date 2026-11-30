import type { PushData, PushDeviceRegister } from "@kit/api-contract";
import { type Db, pushDevice, user } from "@kit/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq, inArray } from "drizzle-orm";
import { DB } from "../../db/db.module.js";
import { PUSH_SENDER, type PushSender } from "./push-sender.adapter.js";

export type PushContent = { title: string; body: string; data: PushData };

/** A Collector's devices, and the one way a push leaves the API. */
@Injectable()
export class PushService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(PUSH_SENDER) private readonly sender: PushSender,
  ) {}

  /** A token belongs to one Collector: the one signed in on that device now. */
  async register(userId: string, device: PushDeviceRegister): Promise<void> {
    const values = { userId, platform: device.platform, updatedAt: new Date() };
    await this.db
      .insert(pushDevice)
      .values({ token: device.token, ...values })
      .onConflictDoUpdate({ target: pushDevice.token, set: values });
  }

  /** Only the Collector who holds the token can drop it. */
  async unregister(userId: string, token: string): Promise<void> {
    await this.db
      .delete(pushDevice)
      .where(and(eq(pushDevice.token, token), eq(pushDevice.userId, userId)));
  }

  /** The devices a push may go to. None when the Collector has push off. */
  async reachableTokens(userId: string): Promise<string[]> {
    const rows = await this.db
      .select({ token: pushDevice.token })
      .from(pushDevice)
      .innerJoin(user, eq(user.id, pushDevice.userId))
      .where(and(eq(pushDevice.userId, userId), eq(user.pushEnabled, true)));
    return rows.map((row) => row.token);
  }

  get reachesPhones(): boolean {
    return this.sender.reachesPhones;
  }

  async deliver(tokens: string[], content: PushContent): Promise<void> {
    const { unregistered } = await this.sender.send(tokens.map((to) => ({ to, ...content })));
    if (unregistered.length > 0) {
      await this.db.delete(pushDevice).where(inArray(pushDevice.token, unregistered));
    }
  }
}
