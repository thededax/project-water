import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

type SqlParam = string | number | bigint | Uint8Array | null;

function normalizeParam(v: unknown): SqlParam {
  if (v === undefined || v === null) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number' || typeof v === 'string' || typeof v === 'bigint') return v;
  if (v instanceof Uint8Array) return v;
  return String(v);
}

class MockD1PreparedStatement {
  readonly sql: string;
  readonly params: SqlParam[];
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync, sql: string, params: SqlParam[] = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }

  bind(...values: unknown[]): MockD1PreparedStatement {
    return new MockD1PreparedStatement(this.db, this.sql, values.map(normalizeParam));
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const stmt = this.db.prepare(this.sql);
    const row = stmt.get(...this.params) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName !== undefined) return (row[colName] as T) ?? null;
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: true; meta: { changes: number; last_row_id: number } }> {
    const stmt = this.db.prepare(this.sql);
    const rows = stmt.all(...this.params) as T[];
    return {
      results: rows,
      success: true,
      meta: { changes: 0, last_row_id: 0 },
    };
  }

  async run(): Promise<{ success: true; meta: { changes: number; last_row_id: number } }> {
    const stmt = this.db.prepare(this.sql);
    const info = stmt.run(...this.params);
    return {
      success: true,
      meta: {
        changes: Number(info.changes ?? 0),
        last_row_id: Number(info.lastInsertRowid ?? 0),
      },
    };
  }

  execSync(): { results: unknown[]; success: true; meta: { changes: number; last_row_id: number } } {
    const trimmed = this.sql.trim().toUpperCase();
    const stmt = this.db.prepare(this.sql);
    if (trimmed.startsWith('SELECT') || trimmed.startsWith('WITH') || trimmed.startsWith('PRAGMA')) {
      return {
        results: stmt.all(...this.params),
        success: true,
        meta: { changes: 0, last_row_id: 0 },
      };
    }
    const info = stmt.run(...this.params);
    return {
      results: [],
      success: true,
      meta: {
        changes: Number(info.changes ?? 0),
        last_row_id: Number(info.lastInsertRowid ?? 0),
      },
    };
  }
}

export class MockD1Database {
  readonly sqlite: DatabaseSync;

  constructor() {
    this.sqlite = new DatabaseSync(':memory:');
    this.sqlite.exec('PRAGMA foreign_keys = ON;');
  }

  prepare(sql: string): MockD1PreparedStatement {
    return new MockD1PreparedStatement(this.sqlite, sql);
  }

  async batch(statements: MockD1PreparedStatement[]): Promise<Array<{ results: unknown[]; success: true; meta: { changes: number; last_row_id: number } }>> {
    this.sqlite.exec('BEGIN IMMEDIATE;');
    try {
      const out = [];
      for (const s of statements) {
        out.push(s.execSync());
      }
      this.sqlite.exec('COMMIT;');
      return out;
    } catch (err) {
      this.sqlite.exec('ROLLBACK;');
      throw err;
    }
  }

  exec(sql: string): void {
    this.sqlite.exec(sql);
  }

  close(): void {
    this.sqlite.close();
  }
}

export function createSeededTestDb(): { db: D1Database; raw: MockD1Database } {
  const raw = new MockD1Database();
  const root = resolve(process.cwd());
  const schemaSql = readFileSync(resolve(root, 'migrations/0001_initial_schema.sql'), 'utf8');
  const seedSql = readFileSync(resolve(root, 'migrations/0002_seed_pilot_bhagalpur.sql'), 'utf8');
  raw.exec(schemaSql);
  raw.exec(seedSql);
  return { db: raw as unknown as D1Database, raw };
}
