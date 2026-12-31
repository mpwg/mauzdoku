// SPDX-License-Identifier: AGPL-3.0-or-later

type SaveCode = "storage" | "conflict" | "corrupt";

export class SaveError extends Error {
  constructor(
    readonly code: SaveCode,
    readonly recover?: () => Promise<void>,
  ) {
    super(code);
  }
}

interface Snapshot<T> {
  schema: 1;
  gameId: string;
  revision: number;
  value: T;
}

function connect() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("mauzdoku", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("saves");
    request.onblocked = request.onerror = () => reject(new SaveError("storage"));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

// Keep the comparison and write in the same transaction across all tabs.
// getAll distinguishes an empty slot from a damaged record containing undefined.
async function transact<R>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  apply: (rows: unknown[], store: IDBObjectStore) => R,
): Promise<R> {
  try {
    return await new Promise<R>((resolve, reject) => {
      const tx = db.transaction("saves", mode);
      const store = tx.objectStore("saves");
      const read = store.getAll("active");
      let result: R;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(new SaveError("storage"));
      read.onsuccess = () => {
        try {
          result = apply(read.result, store);
        } catch (error) {
          tx.abort();
          reject(error);
        }
      };
    });
  } catch (error) {
    throw error instanceof SaveError ? error : new SaveError("storage");
  }
}

export async function openSave<T>(validate: (raw: unknown) => T | null) {
  const db = await connect().catch(() => {
    throw new SaveError("storage");
  });

  function checked(raw: unknown) {
    try {
      return validate(structuredClone(raw));
    } catch {
      return null;
    }
  }

  function decode(row: unknown): Snapshot<T> | null {
    const data = row as Snapshot<unknown>;
    if (
      data?.schema !== 1 ||
      typeof data.gameId !== "string" ||
      !data.gameId ||
      !Number.isSafeInteger(data.revision) ||
      data.revision < 1
    )
      return null;
    const value = checked(data.value);
    return value == null ? null : { ...data, value };
  }

  // The recovery callback may archive only the JSON snapshot the user approved.
  function damaged(original: unknown) {
    return new SaveError("corrupt", () =>
      transact(db, "readwrite", (rows, store) => {
        if (
          !rows.length ||
          decode(rows[0]) ||
          JSON.stringify(original) !== JSON.stringify(rows[0])
        ) {
          throw new SaveError("conflict");
        }
        store.add(rows[0], "backup/" + crypto.randomUUID());
        store.delete("active");
      }),
    );
  }

  const initial = await transact(db, "readonly", (rows) => {
    if (!rows.length) return null;
    const snapshot = decode(rows[0]);
    if (!snapshot) throw damaged(rows[0]);
    return snapshot;
  });
  const gameId = initial?.gameId ?? crypto.randomUUID();
  let revision = initial?.revision ?? 0;
  let queue = Promise.resolve();

  async function save(next: T): Promise<void> {
    const value = checked(next);
    if (value == null) throw new SaveError("corrupt");
    const write = queue.then(async () => {
      await transact(db, "readwrite", (rows, store) => {
        const current = rows.length ? decode(rows[0]) : null;
        if (rows.length && !current) throw damaged(rows[0]);
        if ((current?.revision ?? 0) !== revision || (current && current.gameId !== gameId)) {
          throw new SaveError("conflict");
        }
        store.put(
          { schema: 1, gameId, revision: revision + 1, value } satisfies Snapshot<T>,
          "active",
        );
      });
      revision++;
    });
    queue = write.catch(() => {});
    return write;
  }

  return { value: initial?.value ?? null, save };
}
