import { DatabaseSync } from 'node:sqlite';

const retrySignal = new Int32Array(new SharedArrayBuffer(4));

export function openDurableDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA busy_timeout=5000');
    // Concurrent processes converting a new file to WAL may receive SQLITE_BUSY
    // immediately despite busy_timeout. Retry only initialization, never a debit.
    for (const delay of [10, 25, 50, 100, 0]) {
      try {
        db.exec('PRAGMA journal_mode=WAL');
        break;
      } catch (error) {
        const sqlite = error as { code?: string; errcode?: number };
        if (!delay || sqlite.code !== 'ERR_SQLITE_ERROR' || sqlite.errcode !== 5) throw error;
        Atomics.wait(retrySignal, 0, 0, delay);
      }
    }
    db.exec('PRAGMA synchronous=FULL');
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
