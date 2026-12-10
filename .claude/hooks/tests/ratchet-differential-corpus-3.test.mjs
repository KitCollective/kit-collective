// harness-v2/63: one slice of the differential corpus; see ratchet-differential.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { mismatches, SHARDS, shard, useCheckouts } from "./ratchet-differential.mjs";

const SHARD = 3;
const checkouts = useCheckouts("now");

test(`every command from the hook tests gets the verdict the runner before gave it, in Bash and PowerShell (shard ${SHARD} of ${SHARDS})`, async () => {
  assert.deepEqual(await mismatches(shard(SHARD), checkouts.now), []);
});
