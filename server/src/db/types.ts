export interface DbStatement {
  get<T = unknown>(...params: unknown[]): Promise<T | undefined>;
  all<T = unknown>(...params: unknown[]): Promise<T[]>;
  run(...params: unknown[]): Promise<{ lastInsertRowid?: number | bigint; changes: number }>;
}

export interface Db {
  prepare(sql: string): DbStatement;
  exec(sql: string): Promise<void>;
  /** Run fn inside a transaction. fn receives a Db-like tx bound to one client. */
  transaction<F extends (...args: any[]) => any>(fn: F): (...args: Parameters<F>) => Promise<Awaited<ReturnType<F>>>;
  /** SQLite compat no-op. */
  pragma(_source: string): unknown;
  query<T = unknown>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = unknown>(sql: string, params?: unknown[]): Promise<T | undefined>;
  close?(): Promise<void> | void;
}

export type DbFactory = (resolvedPath: string) => Db | Promise<Db>;
