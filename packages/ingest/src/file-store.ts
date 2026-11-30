import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import type { ImageStore } from "./image-store.js";
import type { RawStore } from "./raw-store.js";

/**
 * Local disk adapters with the same keys as R2 (raw/fka/<sha>.html, kits/fka/<id>/<sha>.<ext>).
 * Only for development and scoped pilots when the lane's R2 is not configured (INGEST_STORE_DIR).
 * The folder can later be synced to the bucket without changing the keys.
 */
function safePath(root: string, key: string): string {
  const base = resolve(root);
  const full = resolve(join(base, key));
  if (!full.startsWith(base + sep)) {
    throw new Error("Object key escapes the store directory");
  }
  return full;
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

export class FsRawStore implements RawStore {
  constructor(private readonly root: string) {}

  async put(key: string, body: string): Promise<void> {
    const path = safePath(this.root, key);
    if (await exists(path)) {
      return;
    }
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body, "utf8");
  }

  async get(key: string): Promise<string | null> {
    try {
      return await readFile(safePath(this.root, key), "utf8");
    } catch {
      return null;
    }
  }

  async exists(key: string): Promise<boolean> {
    return exists(safePath(this.root, key));
  }
}

export class FsImageStore implements ImageStore {
  constructor(private readonly root: string) {}

  async put(key: string, body: Uint8Array, _contentType?: string): Promise<boolean> {
    const path = safePath(this.root, key);
    if (await exists(path)) {
      return false;
    }
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
    return true;
  }

  async exists(key: string): Promise<boolean> {
    return exists(safePath(this.root, key));
  }
}
