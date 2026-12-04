export interface PrivateRecord {
  placeId: string;
  want?: boolean;
  visited?: string;
  starred?: boolean;
  note?: string;
  spentKrw?: number;
  updatedAt: string;
}

export interface PrivateBackup {
  app: 'TravelAtlas';
  schema: 1;
  cityId: string;
  exportedAt: string;
  records: PrivateRecord[];
  settings?: { lang?: 'zh' | 'en'; tripStart?: string; tripEnd?: string };
}

export type PrivateIndex = ReadonlyMap<string, PrivateRecord>;

export interface PrivateStore {
  load(cityId: string): Promise<PrivateIndex>;
  upsert(cityId: string, r: Omit<PrivateRecord, 'updatedAt'>): Promise<PrivateIndex>;
  remove(cityId: string, placeId: string): Promise<PrivateIndex>;
  exportBackup(cityId: string): Promise<PrivateBackup>;
  importBackup(
    json: unknown,
    mode: 'merge' | 'replace',
  ): Promise<{ ok: true; count: number } | { ok: false; error: string }>;
}

type CityData = Pick<PrivateBackup, 'records' | 'settings'>;
type Update = (current: CityData) => CityData;
type Access = (cityId: string, update?: Update) => Promise<CityData>;

const databaseName = 'travelatlas-private';
const storeName = 'cities';
const storagePrefix = 'travelatlas:private:v1:';
const empty = (): CityData => ({ records: [] });
const index = (data: CityData): PrivateIndex => new Map(data.records.map((record) => [record.placeId, record]));
const stableId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null &&
  typeof value === 'object' &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const instant = Date.parse(value);
  return Number.isFinite(instant) && new Date(instant).toISOString().slice(0, 10) === value;
}

function isTimestamp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value) &&
    isDate(value.slice(0, 10)) &&
    Number.isFinite(Date.parse(value))
  );
}

function validatesRecord(value: unknown): value is PrivateRecord {
  return (
    isObject(value) &&
    Object.keys(value).every((key) =>
      ['placeId', 'want', 'visited', 'starred', 'note', 'spentKrw', 'updatedAt'].includes(key),
    ) &&
    stableId(value['placeId']) &&
    isTimestamp(value['updatedAt']) &&
    (value['want'] === undefined || typeof value['want'] === 'boolean') &&
    (value['starred'] === undefined || typeof value['starred'] === 'boolean') &&
    (value['visited'] === undefined || isDate(value['visited'])) &&
    (value['note'] === undefined || typeof value['note'] === 'string') &&
    (value['spentKrw'] === undefined ||
      (typeof value['spentKrw'] === 'number' && Number.isSafeInteger(value['spentKrw']) && value['spentKrw'] >= 0))
  );
}

function validatesSettings(value: unknown): value is NonNullable<PrivateBackup['settings']> {
  return (
    isObject(value) &&
    Object.keys(value).every((key) => ['lang', 'tripStart', 'tripEnd'].includes(key)) &&
    (value['lang'] === undefined || value['lang'] === 'zh' || value['lang'] === 'en') &&
    (value['tripStart'] === undefined || isDate(value['tripStart'])) &&
    (value['tripEnd'] === undefined || isDate(value['tripEnd'])) &&
    !(
      typeof value['tripStart'] === 'string' &&
      typeof value['tripEnd'] === 'string' &&
      value['tripStart'] > value['tripEnd']
    )
  );
}

function validatesBackup(value: unknown): value is PrivateBackup {
  if (
    !isObject(value) ||
    !Object.keys(value).every((key) =>
      ['app', 'schema', 'cityId', 'exportedAt', 'records', 'settings'].includes(key),
    ) ||
    value['app'] !== 'TravelAtlas' ||
    value['schema'] !== 1 ||
    !stableId(value['cityId']) ||
    !isTimestamp(value['exportedAt']) ||
    (value['settings'] !== undefined && !validatesSettings(value['settings']))
  )
    return false;
  const records: unknown = value['records'];
  if (!Array.isArray(records)) return false;
  const ids = new Set<string>();
  for (const record of records) {
    if (!validatesRecord(record) || ids.has(record.placeId)) return false;
    ids.add(record.placeId);
  }
  return true;
}

function storageError(error: unknown): Error {
  if (error instanceof Error && /quota/i.test(error.name + error.message)) return new Error('quota');
  return error instanceof Error ? error : new Error('storage');
}

function openDatabase(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = globalThis.indexedDB.open(databaseName, 1);
    } catch {
      resolve(null);
      return;
    }
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      resolve(null);
    };
    request.onerror = () => resolve(null);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => {
      const database = request.result;
      if (blocked) {
        database.close();
        return;
      }
      database.onversionchange = () => database.close();
      resolve(database);
    };
  });
}

function indexedAccess(database: IDBDatabase, cityId: string, update?: Update): Promise<CityData> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, update ? 'readwrite' : 'readonly');
    const store = transaction.objectStore(storeName);
    const request = store.get(cityId);
    let value: CityData;
    let updateError: unknown;
    transaction.oncomplete = () => resolve(value);
    transaction.onabort = () => reject(updateError ?? transaction.error ?? request.error ?? new Error('storage'));
    request.onsuccess = () => {
      const current: CityData = request.result ?? empty();
      try {
        value = update ? update(current) : current;
        if (update) store.put(value, cityId);
      } catch (error) {
        updateError = error;
        transaction.abort();
      }
    };
  });
}

async function localAccess(cityId: string, update?: Update): Promise<CityData> {
  const key = storagePrefix + cityId;
  const access = () => {
    const raw = globalThis.localStorage.getItem(key);
    const current: CityData = raw === null ? empty() : JSON.parse(raw);
    if (!update) return current;
    const next = update(current);
    globalThis.localStorage.setItem(key, JSON.stringify(next));
    return next;
  };

  // Keep fallback read-modify-write operations serialized across tabs when Web Locks is available.
  const locks = globalThis.navigator?.locks;
  return update && locks ? locks.request(key, async () => access()) : access();
}

function mergeData(current: CityData, incoming: CityData): CityData {
  const records = new Map(index(current));
  for (const record of incoming.records) {
    const previous = records.get(record.placeId);
    if (!previous || Date.parse(record.updatedAt) >= Date.parse(previous.updatedAt))
      records.set(record.placeId, record);
  }
  const settings = incoming.settings ? { ...current.settings, ...incoming.settings } : current.settings;
  if (settings && !validatesSettings(settings)) throw new Error('invalid-settings');
  return { records: [...records.values()], ...(settings ? { settings } : {}) };
}

export function createPrivateStore(): PrivateStore {
  let database: Promise<IDBDatabase | null> | undefined;
  const access: Access = async (cityId, update) => {
    if (!stableId(cityId)) throw new Error('invalid-city');
    try {
      const connection = await (database ??= openDatabase());
      return await (connection ? indexedAccess(connection, cityId, update) : localAccess(cityId, update));
    } catch (error) {
      throw storageError(error);
    }
  };

  return {
    load: async (cityId) => index(await access(cityId)),
    upsert: async (cityId, record) =>
      index(
        await access(cityId, (data) => {
          const records = new Map(index(data));
          const merged: Record<string, unknown> = {
            ...records.get(record.placeId),
            updatedAt: new Date().toISOString(),
          };
          for (const [key, value] of Object.entries(record)) {
            if (value === undefined) delete merged[key];
            else merged[key] = value;
          }
          if (!validatesRecord(merged)) throw new Error('invalid-record');
          records.set(record.placeId, merged);
          return { ...data, records: [...records.values()] };
        }),
      ),
    remove: async (cityId, placeId) =>
      index(
        await access(cityId, (data) => ({
          ...data,
          records: data.records.filter((record) => record.placeId !== placeId),
        })),
      ),
    exportBackup: async (cityId) => ({
      app: 'TravelAtlas',
      schema: 1,
      cityId,
      exportedAt: new Date().toISOString(),
      ...(await access(cityId)),
    }),
    importBackup: async (json, mode) => {
      if (!validatesBackup(json) || (mode !== 'merge' && mode !== 'replace'))
        return { ok: false, error: 'invalid-backup' };
      const incoming: CityData = {
        records: json.records.map((record) => ({ ...record })),
        ...(json.settings ? { settings: { ...json.settings } } : {}),
      };
      try {
        await access(json.cityId, (current) => (mode === 'replace' ? incoming : mergeData(current, incoming)));
        return { ok: true, count: incoming.records.length };
      } catch (error) {
        return { ok: false, error: storageError(error).message };
      }
    },
  };
}
