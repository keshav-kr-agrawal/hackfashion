import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { AwsClient } from "aws4fetch";
import { db } from "./db";

/**
 * Private object storage: R2 or a folder when one is configured, otherwise the database, so a small
 * copy needs nothing but Postgres. Objects are only ever read by the server, which checks who is
 * asking (app/api/img).
 */
export interface Storage {
  put(key: string, bytes: Uint8Array, type: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  /** Succeeds when the object is already gone. */
  delete(key: string): Promise<void>;
}

const KEY = /^[a-z0-9][a-z0-9/_.-]*$/i;
function assertKey(key: string) {
  if (!KEY.test(key) || key.includes("..")) throw new Error(`Bad storage key: ${key}`);
}

class DiskStorage implements Storage {
  constructor(private root: string) {}
  async put(key: string, bytes: Uint8Array) {
    assertKey(key);
    const file = path.join(this.root, key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }
  async get(key: string) {
    assertKey(key);
    return readFile(path.join(this.root, key)).catch((e: NodeJS.ErrnoException) => {
      if (e.code === "ENOENT") return null;
      throw e;
    });
  }
  async delete(key: string) {
    assertKey(key);
    await rm(path.join(this.root, key), { force: true });
  }
}

class DbStorage implements Storage {
  async put(key: string, bytes: Uint8Array) {
    assertKey(key);
    await db()`insert into stored_file (key, bytes) values (${key}, ${Buffer.from(bytes)}) on conflict (key) do update set bytes = excluded.bytes`;
  }
  async get(key: string) {
    assertKey(key);
    const [f] = await db()<{ bytes: Uint8Array }[]>`select bytes from stored_file where key = ${key}`;
    return f ? new Uint8Array(f.bytes) : null;
  }
  async delete(key: string) {
    assertKey(key);
    await db()`delete from stored_file where key = ${key}`;
  }
}

class R2Storage implements Storage {
  private client: AwsClient;
  private base: string;
  constructor(account: string, accessKeyId: string, secretAccessKey: string, bucket: string) {
    this.client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" });
    this.base = `https://${account}.r2.cloudflarestorage.com/${bucket}`;
  }
  private url(key: string) {
    assertKey(key);
    return `${this.base}/${key}`;
  }
  async put(key: string, bytes: Uint8Array, type: string) {
    const res = await this.client.fetch(this.url(key), {
      method: "PUT",
      body: bytes as BodyInit,
      headers: { "Content-Type": type },
    });
    if (!res.ok) throw new Error(`R2 put failed: ${res.status}`);
  }
  async get(key: string) {
    const res = await this.client.fetch(this.url(key));
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`R2 get failed: ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
  async delete(key: string) {
    const res = await this.client.fetch(this.url(key), { method: "DELETE" });
    if (!res.ok && res.status !== 404) throw new Error(`R2 delete failed: ${res.status}`);
  }
}

/** The shipped garments and the demo's pictures live in the repo, not in the bucket. */
const shipped = (key: string) => /^(catalogue|demo)\//.test(key);
const repo = new DiskStorage(process.cwd());

let instance: Storage | undefined;
function backend(): Storage {
  if (instance) return instance;
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, STORAGE_DIR } = process.env;
  if (R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET) {
    return (instance = new R2Storage(R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET));
  }
  // Never a folder by default: a hosted disk is usually wiped on redeploy, which would leave a board of broken images.
  return (instance = STORAGE_DIR ? new DiskStorage(path.resolve(STORAGE_DIR)) : new DbStorage());
}

export const storage: Storage = {
  put: (k, b, t) => backend().put(k, b, t),
  get: (k) => (shipped(k) ? repo.get(k) : backend().get(k)),
  delete: async (k) => { if (!shipped(k)) await backend().delete(k); },
};
