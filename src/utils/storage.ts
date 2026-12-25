import { AppSettings, CadFileRecord, ContractorProject, GpsPoint, SavedRecord } from '../types';

const KEYS = {
  records: 'alaa_ai_records_v1',
  gps: 'alaa_ai_gps_v1',
  projects: 'alaa_ai_projects_v1',
  settings: 'alaa_ai_settings_v1',
  cad: 'alaa_ai_cad_v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  pinEnabled: false,
  pinCode: '123456',
  defaultUnit: 'metric',
  userName: 'علاء',
  companyName: 'مكتب العبقري العربي للاستشارات الهندسية',
  highContrast: false,
  appRating: 5,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...readJson<Partial<AppSettings>>(KEYS.settings, {}) };
}

export function saveSettings(s: AppSettings): void {
  writeJson(KEYS.settings, s);
}

export function loadRecords(): SavedRecord[] {
  return readJson<SavedRecord[]>(KEYS.records, []);
}

export function saveRecords(items: SavedRecord[]): void {
  writeJson(KEYS.records, items);
}

export function loadGpsPoints(): GpsPoint[] {
  return readJson<GpsPoint[]>(KEYS.gps, []);
}

export function saveGpsPoints(items: GpsPoint[]): void {
  writeJson(KEYS.gps, items);
}

export function loadProjects(): ContractorProject[] {
  return readJson<ContractorProject[]>(KEYS.projects, [
    {
      id: 'proj-sample-1',
      name: 'فيلا النخيل السكنية',
      client: 'شركة الرواد للعقارات',
      location: 'الحي الشمالي - قطعة 14',
      budget: 850000,
      spent: 520000,
      progress: 64,
      status: 'active',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'proj-sample-2',
      name: 'تأهيل شبكة صرف الميدان',
      client: 'بلدية المنطقة الوسطى',
      location: 'المحور الرئيسي',
      budget: 420000,
      spent: 390000,
      progress: 92,
      status: 'active',
      updatedAt: new Date().toISOString(),
    },
  ]);
}

export function saveProjects(items: ContractorProject[]): void {
  writeJson(KEYS.projects, items);
}

export function loadCadFiles(): CadFileRecord[] {
  return readJson<CadFileRecord[]>(KEYS.cad, []);
}

export function saveCadFiles(items: CadFileRecord[]): void {
  writeJson(KEYS.cad, items);
}

export function formatNumber(n: number, decimals = 2): string {
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatArabicDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export async function shareOrCopy(title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch {
      // Fallback to clipboard if user cancelled or share unavailable
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    try {
      if (a.parentNode) document.body.removeChild(a);
    } catch {
      // ignore
    }
    URL.revokeObjectURL(url);
  }, 15000);
}
