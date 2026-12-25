export type ScreenId =
  | 'splash'
  | 'lock'
  | 'home'
  | 'engineering'
  | 'area'
  | 'units'
  | 'boq'
  | 'levels'
  | 'pdf'
  | 'gps'
  | 'projects'
  | 'autocad'
  | 'civil'
  | 'camera'
  | 'ocr'
  | 'ai'
  | 'files'
  | 'settings'
  | 'about'
  | 'features'
  | 'surveylib'
  | 'lisp'
  | 'surveyworks'
  | 'guide';

export type SavedRecordType = 'area' | 'boq' | 'level' | 'gps' | 'ocr' | 'camera' | 'civil' | 'cad' | 'unit';

export interface SavedRecord {
  id: string;
  type: SavedRecordType;
  title: string;
  summary: string;
  details: string;
  createdAt: string;
  data?: Record<string, string | number>;
}

export interface GpsPoint {
  id: string;
  name: string;
  code: string;
  lat: number;
  lng: number;
  alt: number | null;
  accuracy: number | null;
  note: string;
  timestamp: string;
}

export interface ContractorProject {
  id: string;
  name: string;
  client: string;
  location: string;
  budget: number;
  spent: number;
  progress: number;
  status: 'active' | 'completed' | 'paused';
  updatedAt: string;
}

export interface AppSettings {
  pinEnabled: boolean;
  pinCode: string;
  defaultUnit: 'metric' | 'imperial';
  userName: string;
  companyName: string;
  highContrast: boolean;
  appRating: number;
}

export interface CadFileRecord {
  id: string;
  name: string;
  ext: 'DXF' | 'DWG' | 'PDF' | 'IMG';
  size: number;
  addedAt: string;
  content?: string; // text content for DXF
  dataUrl?: string; // small images
}
