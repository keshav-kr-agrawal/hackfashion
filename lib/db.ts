import postgres from "postgres";
import { env } from "./env";

type Db = postgres.Sql<{}>;
export type Tx = postgres.TransactionSql<{}>;
/** Anything that can run a query: the pool or an open transaction. */
export type Q = Db | Tx;

const holder = globalThis as unknown as { __ejDb?: Db };

/** One pool per process, kept across dev reloads. */
export function db(): Db {
  return (holder.__ejDb ??= postgres(env.databaseUrl, {
    max: 10,
    // Neon's pooled endpoint runs in transaction mode, where prepared statements do not survive.
    prepare: false,
    onnotice: () => {},
  }));
}

export async function closeDb() {
  await holder.__ejDb?.end({ timeout: 5 });
  holder.__ejDb = undefined;
}

export function tx<T>(fn: (t: Tx) => Promise<T>): Promise<T> {
  return db().begin(fn) as Promise<T>;
}

/**
 * Transaction-scoped locks. Any transaction that touches the ledger takes LEDGER first,
 * before locking rows, so two of them can never deadlock.
 */
export const LOCK = { ledger: 7101, slots: 7102 } as const;
export async function lock(t: Tx, key: number) {
  await t`select pg_advisory_xact_lock(${key})`;
}
