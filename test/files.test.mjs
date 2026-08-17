import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { acquireLock } from "../src/node/files.mjs";

const temporaryRoot = path.join(import.meta.dirname, ".tmp");

function temporaryLock(name) {
  fs.mkdirSync(temporaryRoot, { recursive: true });
  const directory = fs.mkdtempSync(path.join(temporaryRoot, `${name}-`));
  return { directory, file: path.join(directory, "sync.lock") };
}

function cleanup(directory) {
  fs.rmSync(directory, { recursive: true, force: true });
  try { fs.rmdirSync(temporaryRoot); } catch {}
}

test("reclaims a fresh lock whose owner process has stopped", () => {
  const fixture = temporaryLock("dead-lock");
  try {
    fs.writeFileSync(fixture.file, JSON.stringify({ pid: 2147483647, startedAt: new Date().toISOString() }));
    const release = acquireLock(fixture.file);
    assert.equal(fs.existsSync(fixture.file), true);
    release();
    assert.equal(fs.existsSync(fixture.file), false);
  } finally { cleanup(fixture.directory); }
});

test("rejects a lock held by a running process", () => {
  const fixture = temporaryLock("live-lock");
  try {
    const release = acquireLock(fixture.file);
    assert.throws(() => acquireLock(fixture.file), (error) => error.code === "LOCKED" && /PID/u.test(error.message));
    release();
  } finally { cleanup(fixture.directory); }
});

test("an old release callback cannot delete a replacement lock", () => {
  const fixture = temporaryLock("owner-lock");
  try {
    const releaseOld = acquireLock(fixture.file);
    fs.unlinkSync(fixture.file);
    const releaseCurrent = acquireLock(fixture.file);
    releaseOld();
    assert.equal(fs.existsSync(fixture.file), true);
    releaseCurrent();
    assert.equal(fs.existsSync(fixture.file), false);
  } finally { cleanup(fixture.directory); }
});
