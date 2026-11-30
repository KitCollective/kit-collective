import { describe, expect, it } from "vitest";
import { createPaywallRunner, type PaywallActivity } from "../src/premium/paywall-activity";
import { PurchaseCancelledError, purchaseFailure } from "../src/premium/store-billing";

function setup() {
  const states: PaywallActivity[] = [];
  const run = createPaywallRunner((state) => states.push(state));
  return { states, run };
}

describe("createPaywallRunner", () => {
  it("blocks a second purchase while the first is in progress", async () => {
    const { run, states } = setup();
    let calls = 0;
    let finish: (live: boolean) => void = () => {};
    const buy = () => {
      calls += 1;
      return new Promise<boolean>((resolve) => {
        finish = resolve;
      });
    };

    const first = run("purchase", buy);
    await run("purchase", buy);
    await run("restore", buy);
    expect(calls).toBe(1);
    expect(states).toEqual([{ status: "busy", kind: "purchase" }]);

    finish(true);
    await first;
    expect(states.at(-1)).toEqual({ status: "idle" });
  });

  it("takes a new purchase once the first is over", async () => {
    const { run } = setup();
    let calls = 0;
    const buy = async () => {
      calls += 1;
      return true;
    };
    await run("purchase", buy);
    await run("purchase", buy);
    expect(calls).toBe(2);
  });

  it("reports a failed purchase and one that did not turn Plus on", async () => {
    const failed = {
      status: "failed",
      kind: "purchase",
      message: "Købet kunne ikke bekræftes. Prøv igen, eller vælg Gendan køb.",
    };
    const { run, states } = setup();
    await run("purchase", async () => {
      throw new Error("network");
    });
    expect(states.at(-1)).toEqual(failed);
    await run("purchase", async () => false);
    expect(states.at(-1)).toEqual(failed);
  });

  it("is silent when the Collector closes the store's sheet", async () => {
    const { run, states } = setup();
    await run("purchase", async () => {
      throw new PurchaseCancelledError();
    });
    expect(states.at(-1)).toEqual({ status: "idle" });
  });

  it("says what went wrong with a restore", async () => {
    const { run, states } = setup();
    const message = () => {
      const last = states.at(-1);
      return last?.status === "failed" ? last.message : null;
    };
    await run("restore", async () => {
      throw new Error("Ingen tidligere køb fundet");
    });
    expect(message()).toBe("Ingen tidligere køb fundet");
    await run("restore", async () => {
      throw new Error("StoreKit 2: unknown");
    });
    expect(message()).toBe("Købet kunne ikke gendannes. Prøv igen.");
    await run("restore", async () => false);
    expect(message()).toBe("Der er intet aktivt køb at gendanne.");
  });

  it("keeps today's words when the trial cannot start", async () => {
    const { run, states } = setup();
    await run("trial", async () => false);
    expect(states.at(-1)).toEqual({
      status: "failed",
      kind: "trial",
      message: "Prøven kunne ikke starte. Prøv igen.",
    });
  });
});

describe("purchaseFailure", () => {
  it("tells a cancelled purchase from a failed one", () => {
    expect(purchaseFailure({ code: "user-cancelled", message: "x" })).toBeInstanceOf(
      PurchaseCancelledError,
    );
    const failed = purchaseFailure({ code: "network-error", message: "Ingen forbindelse" });
    expect(failed).not.toBeInstanceOf(PurchaseCancelledError);
    expect(failed.message).toBe("Ingen forbindelse");
  });
});
