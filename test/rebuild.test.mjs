import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { SNAPSHOT_BUILDER_REVISION } from "../src/node/snapshot.mjs";

const cliSource = fs.readFileSync(new URL("../src/cli.mjs", import.meta.url), "utf8");

test("snapshot builder revisions force a rebuild after builder logic changes", () => {
  assert.ok(Number.isInteger(SNAPSHOT_BUILDER_REVISION));
  assert.match(cliSource, /state\.snapshotBuilderRevision !== SNAPSHOT_BUILDER_REVISION/u);
  assert.match(cliSource, /snapshotBuilderRevision: SNAPSHOT_BUILDER_REVISION/u);
});
