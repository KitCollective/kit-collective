import { afterEach, describe, expect, test } from "vitest";
import { changed, envelope, type World, world } from "./harness.js";

let w: World;
afterEach(() => w.close());

describe("a redelivered envelope and a restart produce one post, not two", () => {
  test("a /sam delivered twice is answered once", async () => {
    w = world();

    await w.deliver(envelope("slash-command-sam"));
    await w.deliver(envelope("slash-command-sam"));

    expect(w.slack.posted).toHaveLength(1);
    expect(w.acks).toHaveLength(2);
  });

  test("a status mention retried by Slack under the same event id is answered once", async () => {
    w = world();

    await w.deliver(envelope("app-mention-status"));
    await w.deliver(envelope("app-mention-status"));

    expect(w.slack.posted).toHaveLength(1);
  });

  test("an envelope redelivered after a restart is not answered again", async () => {
    w = world();

    await w.deliver(envelope("slash-command-sam"));
    w.restart();
    await w.deliver(envelope("slash-command-sam"));

    expect(w.slack.posted).toHaveLength(1);
  });

  test("a click redelivered after a restart gets one reply", async () => {
    w = world();

    await w.deliver(envelope("block-actions-merge"));
    w.restart();
    await w.deliver(envelope("block-actions-merge"));

    expect(w.slack.ephemeral).toHaveLength(1);
  });

  test("a new /sam with its own trigger id is answered again", async () => {
    w = world();

    await w.deliver(envelope("slash-command-sam"));
    await w.deliver(
      changed(
        "slash-command-sam",
        ["trigger_id"],
        "8301234567999.1234567890.99999999999999999999999999999999",
      ),
    );

    expect(w.slack.posted).toHaveLength(2);
  });
});
