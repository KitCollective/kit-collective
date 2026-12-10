// harness-v2/63: the differential corpus, as much as this checkout's hook list calls for; see
// ratchet-differential.mjs. Every command in Bash and PowerShell when the hooks are in-process
// modules; while they are `.sh` scripts, every command once (Bash and PowerShell by turn) and in
// both tools when its two recorded verdicts differ, because the corpus through a bash per hook is
// bound by the CI machine's CPU and the merge queue's check limit is 30 minutes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { mismatches, SELECTED, useCheckouts } from "./ratchet-differential.mjs";

const checkouts = useCheckouts("now");

test("every command from the hook tests gets the verdict the runner before gave it, in Bash and PowerShell", async () => {
  assert.deepEqual(await mismatches(SELECTED, checkouts.now), []);
});
