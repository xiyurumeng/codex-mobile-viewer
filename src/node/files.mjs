import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";

export function ensureDir(directory) { fs.mkdirSync(directory, { recursive: true }); }
export function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (error) { if (error.code === "ENOENT") return fallback; throw error; }
}
export function writeJsonAtomic(file, value) {
  ensureDir(path.dirname(file));
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(temporary, file);
}
export function writeAtomic(file, content) {
  ensureDir(path.dirname(file));
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, content);
  fs.renameSync(temporary, file);
}
export function walkFiles(root, suffix = "") {
  if (!fs.existsSync(root)) return [];
  const output = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) output.push(...walkFiles(full, suffix));
    else if (!suffix || entry.name.endsWith(suffix)) output.push(full);
  }
  return output;
}
export function sha256(value) { return createHash("sha256").update(value).digest("hex"); }
function processStatus(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return "unknown";
  try { process.kill(pid, 0); return "running"; }
  catch (error) { return error.code === "ESRCH" ? "stopped" : "unknown"; }
}

function readLockOwner(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch { return null; }
}

export function acquireLock(file, staleMilliseconds = 30 * 60 * 1000) {
  ensureDir(path.dirname(file));
  const ownerToken = randomUUID();
  let created = false;
  let fd;
  try {
    fd = fs.openSync(file, "wx", 0o600);
    created = true;
    fs.writeFileSync(fd, JSON.stringify({ ownerToken, pid: process.pid, startedAt: new Date().toISOString() }));
    return () => {
      try { fs.closeSync(fd); } catch {}
      const current = readLockOwner(file);
      if (current?.ownerToken === ownerToken) {
        try { fs.unlinkSync(file); } catch {}
      }
    };
  } catch (error) {
    if (created) {
      try { fs.closeSync(fd); } catch {}
      try { fs.unlinkSync(file); } catch {}
      throw error;
    }
    if (error.code !== "EEXIST") throw error;
    const owner = readLockOwner(file);
    const status = processStatus(Number(owner?.pid));
    let age = 0;
    try { age = Date.now() - fs.statSync(file).mtimeMs; } catch (statError) {
      if (statError.code === "ENOENT") return acquireLock(file, staleMilliseconds);
      throw statError;
    }
    if (status === "stopped" || (status === "unknown" && age > staleMilliseconds)) {
      try { fs.unlinkSync(file); }
      catch (unlinkError) { if (unlinkError.code !== "ENOENT") throw unlinkError; }
      return acquireLock(file, staleMilliseconds);
    }
    const detail = owner?.pid ? `（PID ${owner.pid}）` : "";
    const lockError = new Error(`另一个同步进程正在运行${detail}，请等待其完成。`);
    lockError.code = "LOCKED";
    throw lockError;
  }
}
