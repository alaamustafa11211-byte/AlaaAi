import { DxfEntity } from './dxfParser';
import { UnderlaySheet } from './cadFileIO';

const DB_NAME = 'alaa_cad_db_v1';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const CLIPBOARD_KEY = 'clipboard';
const WORKSPACE_KEY = 'workspace';

export const CAD_CLIPBOARD_LOCAL_KEY = 'alaa_cad_clipboard_v1';
export const CAD_SYNC_CHANNEL = 'alaa_cad_sync_v1';
export const LAST_SCREEN_KEY = 'alaa_ai_last_screen_v1';

export interface CadClipboardPayload {
  entities: DxfEntity[];
  layerColors: Record<string, string>;
  sourceFile: string;
  basePoint?: { x: number; y: number };
  insunits?: number;
  insbase?: { x: number; y: number };
  copiedAt: number;
}

export interface SavedCadTab {
  id: string;
  fileName: string;
  entities: DxfEntity[];
  layers: string[];
  layerColors: Record<string, string>;
  hiddenLayers: string[];
  activeLayer: string;
  activeColor: string;
  insunits?: number;
  insbase?: { x: number; y: number };
  spaceFilter: 'model' | 'all';
  paperEntityCount: number;
  pointStyle: { pdmode: number; pdsize: number; relative: boolean };
  customBlocks: Record<string, DxfEntity[]>;
  underlay: UnderlaySheet | null;
  view: { scale: number; offsetX: number; offsetY: number; originX: number; originY: number };
  workspaceMode?: 'model' | 'layout';
}

export interface CadWorkspaceSnapshot {
  fileName: string;
  entities: DxfEntity[];
  layers: string[];
  layerColors: Record<string, string>;
  hiddenLayers: string[];
  activeLayer: string;
  activeColor: string;
  insunits?: number;
  insbase?: { x: number; y: number };
  spaceFilter: 'model' | 'all';
  paperEntityCount: number;
  pointStyle: { pdmode: number; pdsize: number; relative: boolean };
  customBlocks: Record<string, DxfEntity[]>;
  underlay: UnderlaySheet | null;
  view: { scale: number; offsetX: number; offsetY: number; originX: number; originY: number };
  lastCmd: string;
  recentCmds: string[];
  savedAt: number;
  tabs?: SavedCadTab[];
  activeTabId?: string;
}

/** Exact conversion factor from DXF/DWG $INSUNITS code to meters. Returns null if unitless/unknown. */
export function getUnitScaleToMeters(insunits?: number): number | null {
  switch (insunits) {
    case 1: return 0.0254;       // Inches
    case 2: return 0.3048;       // Feet
    case 3: return 1609.344;     // Miles
    case 4: return 0.001;        // Millimeters
    case 5: return 0.01;         // Centimeters
    case 6: return 1;            // Meters
    case 7: return 1000;         // Kilometers
    case 8: return 2.54e-8;      // Microinches
    case 9: return 2.54e-5;      // Mils
    case 10: return 0.9144;      // Yards
    case 13: return 1e-6;        // Microns
    case 14: return 0.1;         // Decimeters
    case 15: return 10;          // Decameters
    case 16: return 100;         // Hectometers
    case 21: return 0.3048006096; // US Survey Feet
    default: return null;        // 0 = Unitless / unspecified
  }
}

export function getUnitShortLabel(insunits?: number): string {
  switch (insunits) {
    case 1: return 'in';
    case 2: return 'ft';
    case 3: return 'mi';
    case 4: return 'mm';
    case 5: return 'cm';
    case 6: return 'm';
    case 7: return 'km';
    case 10: return 'yd';
    case 14: return 'dm';
    case 21: return 'USft';
    default: return '';
  }
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openCadDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openCadDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<boolean> {
  const db = await openCadDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).put(value, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openCadDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function broadcastCadClipboard(copiedAt: number): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CAD_SYNC_CHANNEL);
      ch.postMessage({ type: 'clipboard-updated', copiedAt });
      ch.close();
    }
  } catch {
    /* ignore */
  }
}

export function readLocalClipboardFast(): CadClipboardPayload {
  try {
    const raw = window.localStorage.getItem(CAD_CLIPBOARD_LOCAL_KEY);
    if (!raw) return { entities: [], layerColors: {}, sourceFile: '', copiedAt: 0 };
    const parsed = JSON.parse(raw) as Partial<CadClipboardPayload>;
    if (Array.isArray(parsed?.entities)) {
      return {
        entities: parsed.entities,
        layerColors: parsed.layerColors && typeof parsed.layerColors === 'object' ? parsed.layerColors : {},
        sourceFile: typeof parsed.sourceFile === 'string' ? parsed.sourceFile : '',
        basePoint:
          parsed.basePoint && Number.isFinite(parsed.basePoint.x) && Number.isFinite(parsed.basePoint.y)
            ? { x: parsed.basePoint.x, y: parsed.basePoint.y }
            : undefined,
        insunits: typeof parsed.insunits === 'number' ? parsed.insunits : undefined,
        insbase:
          parsed.insbase && Number.isFinite(parsed.insbase.x) && Number.isFinite(parsed.insbase.y)
            ? { x: parsed.insbase.x, y: parsed.insbase.y }
            : undefined,
        copiedAt: typeof parsed.copiedAt === 'number' ? parsed.copiedAt : 0,
      };
    }
  } catch {
    /* ignore */
  }
  return { entities: [], layerColors: {}, sourceFile: '', copiedAt: 0 };
}

/** Saves clipboard to IndexedDB (unlimited size for full drawings!) + best-effort localStorage + BroadcastChannel. */
export async function saveCadClipboardDb(payload: CadClipboardPayload): Promise<boolean> {
  let savedIdb = false;
  try {
    savedIdb = await idbSet(CLIPBOARD_KEY, payload);
  } catch {
    savedIdb = false;
  }
  try {
    const serialized = JSON.stringify(payload);
    if (serialized.length <= 2_500_000) {
      window.localStorage.setItem(CAD_CLIPBOARD_LOCAL_KEY, serialized);
    } else {
      // Remove stale smaller snapshot so readers fall through to IndexedDB instead of pasting an old drawing!
      window.localStorage.removeItem(CAD_CLIPBOARD_LOCAL_KEY);
    }
  } catch {
    try {
      window.localStorage.removeItem(CAD_CLIPBOARD_LOCAL_KEY);
    } catch {
      /* ignore */
    }
  }
  broadcastCadClipboard(payload.copiedAt);
  return savedIdb;
}

export async function loadCadClipboardDb(): Promise<CadClipboardPayload> {
  const fromIdb = await idbGet<CadClipboardPayload>(CLIPBOARD_KEY);
  const fromLocal = readLocalClipboardFast();
  if (fromIdb && Array.isArray(fromIdb.entities) && fromIdb.entities.length > 0) {
    if ((fromIdb.copiedAt || 0) >= (fromLocal.copiedAt || 0)) return fromIdb;
  }
  if (fromLocal.entities.length > 0) return fromLocal;
  return { entities: [], layerColors: {}, sourceFile: '', copiedAt: 0 };
}

export async function saveCadWorkspaceDb(snapshot: CadWorkspaceSnapshot): Promise<boolean> {
  try {
    return await idbSet(WORKSPACE_KEY, snapshot);
  } catch {
    return false;
  }
}

export async function loadCadWorkspaceDb(): Promise<CadWorkspaceSnapshot | null> {
  try {
    const data = await idbGet<CadWorkspaceSnapshot>(WORKSPACE_KEY);
    if (data && Array.isArray(data.entities) && Array.isArray(data.layers)) return data;
    return null;
  } catch {
    return null;
  }
}

export async function clearCadWorkspaceDb(): Promise<void> {
  await idbDelete(WORKSPACE_KEY);
}
