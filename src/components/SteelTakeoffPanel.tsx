import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Trash2,
  Download,
  Save,
  BookOpen,
  X,
  Paintbrush,
  ListChecks,
  ArrowRight,
} from 'lucide-react';
import {
  BEAM_STANDARDS,
  CHANNEL_STANDARDS,
  PIPE_STANDARDS,
  STEEL_MATERIALS,
  STEEL_SHAPES,
  STEEL_SHAPE_MAP,
  KG_TO_LB,
  M_TO_FT,
  CalcMode,
  LenUnit,
  SteelShapeId,
  UnitSystem,
  calculateSteelItem,
  lenToMm,
  mmToLen,
} from '../data/steelCatalog';
import { SavedRecord } from '../types';
import { downloadTextFile, formatNumber } from '../utils/storage';

const STEEL_JOB_STORAGE_KEY = 'alaa_ai_steel_takeoff_job_v1';

interface SteelJobItem {
  id: string;
  shapeId: SteelShapeId;
  shapeName: string;
  label: string;
  materialName: string;
  dimsSummary: string;
  lengthLabel: string;
  qty: number;
  weightKg: number;
  paintAreaM2: number;
  cost: number;
  createdAt: string;
}

interface SteelJobState {
  jobName: string;
  items: SteelJobItem[];
}

function loadSteelJob(): SteelJobState {
  try {
    const raw = localStorage.getItem(STEEL_JOB_STORAGE_KEY);
    if (!raw) return { jobName: 'مشروع ستيل جديد', items: [] };
    const parsed = JSON.parse(raw) as SteelJobState;
    return {
      jobName: typeof parsed.jobName === 'string' && parsed.jobName.trim() ? parsed.jobName : 'مشروع ستيل جديد',
      items: Array.isArray(parsed.items) ? parsed.items : [],
    };
  } catch {
    return { jobName: 'مشروع ستيل جديد', items: [] };
  }
}

// Compact crisp isometric/section SVG icons for the 20 steel shapes
function SteelShapeIcon({ id, className = 'w-11 h-11' }: { id: SteelShapeId; className?: string }) {
  const stroke = '#fae8b2';
  const fill = 'rgba(226,184,89,0.22)';
  const accent = '#e2b859';
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {id === 'plate' && (
        <>
          <polygon points="8,36 32,22 56,34 32,48" fill={fill} stroke={stroke} strokeWidth="2" />
          <polygon points="8,36 8,42 32,54 32,48" fill="rgba(226,184,89,0.35)" stroke={stroke} strokeWidth="1.8" />
          <polygon points="32,48 32,54 56,40 56,34" fill="rgba(226,184,89,0.16)" stroke={stroke} strokeWidth="1.8" />
        </>
      )}
      {id === 'flat' && (
        <>
          <polygon points="8,30 44,14 56,22 20,38" fill={fill} stroke={stroke} strokeWidth="2" />
          <polygon points="8,30 8,38 20,46 20,38" fill="rgba(226,184,89,0.38)" stroke={stroke} strokeWidth="1.8" />
          <polygon points="20,38 20,46 56,30 56,22" fill="rgba(226,184,89,0.16)" stroke={stroke} strokeWidth="1.8" />
        </>
      )}
      {id === 'square' && (
        <>
          <polygon points="10,24 38,10 54,19 26,33" fill={fill} stroke={stroke} strokeWidth="2" />
          <polygon points="10,24 10,42 26,51 26,33" fill="rgba(226,184,89,0.38)" stroke={stroke} strokeWidth="1.8" />
          <polygon points="26,33 26,51 54,37 54,19" fill="rgba(226,184,89,0.18)" stroke={stroke} strokeWidth="1.8" />
        </>
      )}
      {id === 'round' && (
        <>
          <path d="M18,24 L40,12 A10,14 25 0,1 52,32 L30,44" fill={fill} stroke={stroke} strokeWidth="2" />
          <ellipse cx="24" cy="34" rx="10" ry="13" transform="rotate(-15 24 34)" fill="rgba(226,184,89,0.38)" stroke={stroke} strokeWidth="2" />
          <line x1="17" y1="27" x2="31" y2="41" stroke={accent} strokeWidth="1.2" />
          <line x1="15" y1="33" x2="29" y2="46" stroke={accent} strokeWidth="1.2" />
        </>
      )}
      {id === 'hex' && (
        <>
          <polygon points="12,30 20,20 32,22 36,34 28,46 16,44" fill="rgba(226,184,89,0.38)" stroke={stroke} strokeWidth="2" />
          <polyline points="20,20 38,10 50,12 54,24 46,36 28,46" stroke={stroke} strokeWidth="1.8" fill="none" />
          <line x1="32" y1="22" x2="50" y2="12" stroke={stroke} strokeWidth="1.4" />
          <line x1="36" y1="34" x2="54" y2="24" stroke={stroke} strokeWidth="1.4" />
        </>
      )}
      {id === 'pipe' && (
        <>
          <path d="M18,22 L40,10 A10,13 0 0,1 52,30 L30,42" fill={fill} stroke={stroke} strokeWidth="2" />
          <ellipse cx="24" cy="32" rx="10" ry="13" transform="rotate(-15 24 32)" fill="#0d0a06" stroke={stroke} strokeWidth="2" />
          <ellipse cx="24" cy="32" rx="6" ry="8.5" transform="rotate(-15 24 32)" fill="#090805" stroke={accent} strokeWidth="1.6" />
        </>
      )}
      {id === 'tube' && (
        <>
          <polygon points="10,24 36,10 54,19 28,33" fill={fill} stroke={stroke} strokeWidth="2" />
          <polygon points="10,24 10,44 28,54 28,33" fill="#0d0a06" stroke={stroke} strokeWidth="2" />
          <polygon points="14,29 14,42 24,47 24,34" fill="#090805" stroke={accent} strokeWidth="1.5" />
          <polygon points="28,33 28,54 54,40 54,19" fill="rgba(226,184,89,0.16)" stroke={stroke} strokeWidth="2" />
        </>
      )}
      {id === 'angle' && (
        <>
          <path d="M12,18 L18,15 L18,39 L34,47 L34,53 L12,42 Z" fill="rgba(226,184,89,0.34)" stroke={stroke} strokeWidth="1.8" />
          <polyline points="18,15 44,6 44,26 54,32 54,38 34,47" stroke={stroke} strokeWidth="1.8" fill="none" />
          <line x1="18" y1="39" x2="44" y2="26" stroke={accent} strokeWidth="1.4" />
          <line x1="34" y1="53" x2="54" y2="38" stroke={stroke} strokeWidth="1.6" />
        </>
      )}
      {id === 'channel' && (
        <>
          <path d="M14,16 L34,16 L34,23 L21,23 L21,43 L34,43 L34,50 L14,50 Z" fill="rgba(226,184,89,0.34)" stroke={stroke} strokeWidth="2" />
          <polyline points="14,16 32,8 50,8 50,15 34,23" stroke={stroke} strokeWidth="1.6" fill={fill} />
          <line x1="34" y1="50" x2="50" y2="41" stroke={stroke} strokeWidth="1.6" />
          <line x1="50" y1="8" x2="50" y2="41" stroke={stroke} strokeWidth="1.6" />
        </>
      )}
      {id === 'beam' && (
        <>
          <path d="M14,18 L40,18 L40,24 L31,24 L31,42 L40,42 L40,48 L14,48 L14,42 L23,42 L23,24 L14,24 Z" fill="rgba(226,184,89,0.34)" stroke={stroke} strokeWidth="2" />
          <polyline points="14,18 28,10 52,10 40,18" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <line x1="52" y1="10" x2="52" y2="16" stroke={stroke} strokeWidth="1.6" />
          <line x1="40" y1="48" x2="52" y2="40" stroke={stroke} strokeWidth="1.6" />
          <line x1="52" y1="16" x2="40" y2="24" stroke={stroke} strokeWidth="1.4" />
          <line x1="52" y1="40" x2="52" y2="34" stroke={stroke} strokeWidth="1.6" />
          <line x1="44" y1="21" x2="44" y2="38" stroke={accent} strokeWidth="1.3" />
        </>
      )}
      {id === 'tee' && (
        <>
          <path d="M12,18 L44,18 L44,25 L31,25 L31,50 L24,50 L24,25 L12,25 Z" fill="rgba(226,184,89,0.34)" stroke={stroke} strokeWidth="2" />
          <polyline points="12,18 26,10 54,10 44,18" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <line x1="54" y1="10" x2="54" y2="17" stroke={stroke} strokeWidth="1.6" />
          <line x1="54" y1="17" x2="44" y2="25" stroke={stroke} strokeWidth="1.5" />
          <line x1="31" y1="50" x2="44" y2="41" stroke={stroke} strokeWidth="1.6" />
        </>
      )}
      {id === 'cpurlin' && (
        <path d="M40,20 L40,14 L16,14 L16,50 L40,50 L40,44 L36,44 L36,46 L20,46 L20,18 L36,18 L36,20 Z" fill={fill} stroke={stroke} strokeWidth="2" />
      )}
      {id === 'zpurlin' && (
        <path d="M14,22 L14,14 L34,14 L34,46 L48,46 L48,38 L52,38 L52,50 L30,50 L30,18 L18,18 L18,22 Z" fill={fill} stroke={stroke} strokeWidth="2" />
      )}
      {id === 'hat' && (
        <path d="M6,42 L18,42 L24,18 L40,18 L46,42 L58,42 L58,46 L42,46 L36,22 L28,22 L22,46 L6,46 Z" fill={fill} stroke={stroke} strokeWidth="2" />
      )}
      {id === 'rebar' && (
        <>
          <line x1="14" y1="44" x2="46" y2="16" stroke={stroke} strokeWidth="10" />
          <line x1="14" y1="44" x2="46" y2="16" stroke="#0b0906" strokeWidth="6" />
          {[18, 24, 30, 36, 42].map((v, i) => (
            <line key={i} x1={v - 3} y1={52 - i * 6.5} x2={v + 5} y2={48 - i * 6.5} stroke={accent} strokeWidth="2" />
          ))}
        </>
      )}
      {id === 'grating' && (
        <>
          <polygon points="8,36 30,16 56,28 34,48" fill={fill} stroke={stroke} strokeWidth="1.8" />
          <line x1="16" y1="39" x2="38" y2="19" stroke={stroke} strokeWidth="1.5" />
          <line x1="25" y1="44" x2="47" y2="24" stroke={stroke} strokeWidth="1.5" />
          <line x1="16" y1="29" x2="41" y2="41" stroke={accent} strokeWidth="1.5" />
          <line x1="23" y1="22" x2="48" y2="34" stroke={accent} strokeWidth="1.5" />
          <line x1="8" y1="36" x2="8" y2="42" stroke={stroke} strokeWidth="1.8" />
          <line x1="34" y1="48" x2="34" y2="54" stroke={stroke} strokeWidth="1.8" />
          <line x1="8" y1="42" x2="34" y2="54" stroke={stroke} strokeWidth="1.8" />
          <line x1="34" y1="54" x2="56" y2="34" stroke={stroke} strokeWidth="1.8" />
        </>
      )}
      {id === 'wiremesh' && (
        <>
          {[14, 24, 34, 44].map((x, i) => (
            <line key={`v${i}`} x1={x} y1={14 + (i % 2)} x2={x - 6} y2={50} stroke={stroke} strokeWidth="2" />
          ))}
          {[18, 28, 38, 46].map((y, i) => (
            <line key={`h${i}`} x1={10} y1={y} x2={52} y2={y - 6} stroke={accent} strokeWidth="2" />
          ))}
        </>
      )}
      {id === 'flange' && (
        <>
          <circle cx="32" cy="32" r="22" fill={fill} stroke={stroke} strokeWidth="2" />
          <circle cx="32" cy="32" r="9" fill="#090805" stroke={stroke} strokeWidth="2" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <circle
                key={deg}
                cx={32 + Math.cos(rad) * 16}
                cy={32 + Math.sin(rad) * 16}
                r="2.2"
                fill="#090805"
                stroke={accent}
                strokeWidth="1.4"
              />
            );
          })}
        </>
      )}
      {id === 'cone' && (
        <>
          <path d="M12,20 L20,46 A12,5 0 0,0 44,46 L52,20" fill={fill} stroke={stroke} strokeWidth="2" />
          <ellipse cx="32" cy="20" rx="20" ry="7" fill="rgba(226,184,89,0.28)" stroke={stroke} strokeWidth="2" />
        </>
      )}
      {id === 'sphere' && (
        <>
          <defs>
            <radialGradient id="spGrad" cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#fae8b2" stopOpacity="0.85" />
              <stop offset="60%" stopColor="#b88d32" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#1f180b" stopOpacity="0.9" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="21" fill="url(#spGrad)" stroke={stroke} strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

// Detailed blueprint cross-section SVG diagram with dimension callouts for active calculator
function SteelSectionDiagram({ shapeId }: { shapeId: SteelShapeId }) {
  const hatchId = `hatch-${shapeId}`;
  return (
    <svg viewBox="0 0 180 120" className="w-full max-w-[190px] h-28 shrink-0" fill="none">
      <defs>
        <pattern id={hatchId} width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(226,184,89,0.45)" strokeWidth="1.2" />
        </pattern>
      </defs>
      <rect width="180" height="120" rx="12" fill="#090805" stroke="rgba(226,184,89,0.22)" />

      {(shapeId === 'round' || shapeId === 'rebar') && (
        <>
          <circle cx="80" cy="62" r="38" fill={`url(#${hatchId})`} stroke="#fae8b2" strokeWidth="2.2" />
          <line x1="53" y1="89" x2="107" y2="35" stroke="#e2b859" strokeWidth="1.4" />
          <text x="135" y="34" fill="#fae8b2" fontSize="13" fontFamily="IBM Plex Mono" fontWeight="700">ØD</text>
          <polyline points="107,35 122,22 152,22" stroke="#e2b859" strokeWidth="1" />
        </>
      )}
      {shapeId === 'hex' && (
        <>
          <polygon points="82,22 114,41 114,79 82,98 50,79 50,41" fill={`url(#${hatchId})`} stroke="#fae8b2" strokeWidth="2.2" />
          <line x1="50" y1="79" x2="50" y2="112" stroke="#e2b859" strokeWidth="1" />
          <line x1="114" y1="79" x2="114" y2="112" stroke="#e2b859" strokeWidth="1" />
          <line x1="52" y1="108" x2="112" y2="108" stroke="#e2b859" strokeWidth="1.2" />
          <text x="82" y="105" textAnchor="middle" fill="#fae8b2" fontSize="12" fontFamily="IBM Plex Mono" fontWeight="700">S</text>
        </>
      )}
      {shapeId === 'pipe' && (
        <>
          <circle cx="86" cy="60" r="38" fill={`url(#${hatchId})`} stroke="#fae8b2" strokeWidth="2.2" />
          <circle cx="86" cy="60" r="27" fill="#090805" stroke="#fae8b2" strokeWidth="2" />
          <line x1="124" y1="22" x2="150" y2="22" stroke="#e2b859" strokeWidth="1" />
          <text x="142" y="35" fill="#fae8b2" fontSize="11" fontFamily="IBM Plex Mono">D</text>
          <line x1="113" y1="60" x2="145" y2="60" stroke="#e2b859" strokeWidth="1.2" />
          <text x="148" y="64" fill="#e2b859" fontSize="11" fontFamily="IBM Plex Mono">t</text>
        </>
      )}
      {shapeId === 'tube' && (
        <>
          <rect x="44" y="26" width="90" height="66" rx="4" fill={`url(#${hatchId})`} stroke="#fae8b2" strokeWidth="2.2" />
          <rect x="56" y="38" width="66" height="42" rx="2" fill="#090805" stroke="#fae8b2" strokeWidth="1.8" />
          <text x="26" y="63" fill="#fae8b2" fontSize="12" fontFamily="IBM Plex Mono">h</text>
          <text x="89" y="19" textAnchor="middle" fill="#fae8b2" fontSize="12" fontFamily="IBM Plex Mono">b</text>
          <text x="146" y="63" fill="#e2b859" fontSize="11" fontFamily="IBM Plex Mono">t</text>
        </>
      )}
      {shapeId === 'beam' && (
        <>
          <path d="M52,22 L128,22 L128,34 L97,34 L97,86 L128,86 L128,98 L52,98 L52,86 L83,86 L83,34 L52,34 Z" fill={`url(#${hatchId})`} stroke="#fae8b2" strokeWidth="2.2" />
          <text x="90" y="16" textAnchor="middle" fill="#fae8b2" fontSize="11" fontFamily="IBM Plex Mono">b</text>
          <text x="36" y="64" fill="#fae8b2" fontSize="11" fontFamily="IBM Plex Mono">h</text>
          <text x="138" y="33" fill="#e2b859" fontSize="10" fontFamily="IBM Plex Mono">tf</text>
          <text x="104" y="64" fill="#e2b859" fontSize="10" fontFamily="IBM Plex Mono">tw</text>
        </>
      )}
      {shapeId === 'channel' && (
        <>
          <path d="M58,20 L122,20 L122,32 L72,32 L72,88 L122,88 L122,100 L58,100 Z" fill={`url(#${hatchId})`} stroke="#fae8b2" strokeWidth="2.2" />
          <text x="92" y="15" textAnchor="middle" fill="#fae8b2" fontSize="11" fontFamily="IBM Plex Mono">b</text>
          <text x="42" y="64" fill="#fae8b2" fontSize="11" fontFamily="IBM Plex Mono">h</text>
          <text x="130" y="31" fill="#e2b859" fontSize="10" fontFamily="IBM Plex Mono">tf</text>
          <text x="80" y="64" fill="#e2b859" fontSize="10" fontFamily="IBM Plex Mono">tw</text>
        </>
      )}
      {shapeId === 'angle' && (
        <>
          <path d="M56,22 L70,22 L70,84 L126,84 L126,98 L56,98 Z" fill={`url(#${hatchId})`} stroke="#fae8b2" strokeWidth="2.2" />
          <text x="42" y="62" fill="#fae8b2" fontSize="11" fontFamily="IBM Plex Mono">A</text>
          <text x="92" y="112" textAnchor="middle" fill="#fae8b2" fontSize="11" fontFamily="IBM Plex Mono">B</text>
          <text x="76" y="42" fill="#e2b859" fontSize="10" fontFamily="IBM Plex Mono">t</text>
        </>
      )}
      {(shapeId === 'flat' || shapeId === 'plate' || shapeId === 'square') && (
        <>
          <rect x="44" y={shapeId === 'square' ? 28 : 42} width="92" height={shapeId === 'square' ? 62 : 34} fill={`url(#${hatchId})`} stroke="#fae8b2" strokeWidth="2.2" />
          <text x="90" y={shapeId === 'square' ? 21 : 35} textAnchor="middle" fill="#fae8b2" fontSize="11" fontFamily="IBM Plex Mono">
            {shapeId === 'square' ? 'a' : shapeId === 'plate' ? 'W × L' : 'b'}
          </text>
          <text x="145" y="63" fill="#e2b859" fontSize="11" fontFamily="IBM Plex Mono">
            {shapeId === 'square' ? 'a' : 't'}
          </text>
        </>
      )}
      {!['round', 'rebar', 'hex', 'pipe', 'tube', 'beam', 'channel', 'angle', 'flat', 'plate', 'square'].includes(shapeId) && (
        <g transform="translate(50,18) scale(1.25)">
          <SteelShapeIcon id={shapeId} className="w-16 h-16" />
        </g>
      )}
    </svg>
  );
}

export function SteelTakeoffPanel({
  onSaveRecord,
  onToast,
}: {
  onSaveRecord: (r: Omit<SavedRecord, 'id' | 'createdAt'>) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [view, setView] = useState<'grid' | 'calc' | 'job'>('grid');
  const [shapeId, setShapeId] = useState<SteelShapeId>('beam');
  const [unitSys, setUnitSys] = useState<UnitSystem>('metric');
  const [calcMode, setCalcMode] = useState<CalcMode>('by_length');
  const [lenUnit, setLenUnit] = useState<LenUnit>('m');

  const [materialId, setMaterialId] = useState('steel');
  const [customDensity, setCustomDensity] = useState('7.85');
  const [dims, setDims] = useState<Record<string, string>>(() =>
    Object.fromEntries(STEEL_SHAPE_MAP.beam.fields.map((f) => [f.key, String(f.defaultMm)]))
  );
  const [lengthInput, setLengthInput] = useState('12');
  const [targetWeightInput, setTargetWeightInput] = useState('100');
  const [qty, setQty] = useState('1');
  const [pricePerUnit, setPricePerUnit] = useState('0');
  const [selectedStandardName, setSelectedStandardName] = useState<string | null>(null);
  const [standardKgPerM, setStandardKgPerM] = useState<number | null>(null);
  const [gratingClosed, setGratingClosed] = useState(false);
  const [gratingInterlock, setGratingInterlock] = useState(false);

  // Standards catalog modal
  const [showCatalog, setShowCatalog] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogFamily, setCatalogFamily] = useState<string>('');

  // Persistent whole-job list
  const [job, setJob] = useState<SteelJobState>(() => loadSteelJob());

  useEffect(() => {
    try {
      localStorage.setItem(STEEL_JOB_STORAGE_KEY, JSON.stringify(job));
    } catch {
      // ignore storage errors
    }
  }, [job]);

  const shape = STEEL_SHAPE_MAP[shapeId];
  const activeMaterial = STEEL_MATERIALS.find((m) => m.id === materialId) || STEEL_MATERIALS[0];
  const dimUnit: LenUnit = unitSys === 'metric' ? 'mm' : 'in';

  const selectShape = (id: SteelShapeId) => {
    const def = STEEL_SHAPE_MAP[id];
    setShapeId(id);
    setSelectedStandardName(null);
    setStandardKgPerM(null);
    setCalcMode('by_length');
    const nextDims: Record<string, string> = {};
    for (const f of def.fields) {
      if (f.unitKind === 'count') nextDims[f.key] = String(f.defaultMm);
      else nextDims[f.key] = String(Number(mmToLen(f.defaultMm, unitSys === 'metric' ? 'mm' : 'in').toFixed(2)));
    }
    setDims(nextDims);
    setLengthInput(unitSys === 'metric' ? String(def.defaultLenM) : String(Number((def.defaultLenM * M_TO_FT).toFixed(2))));
    setLenUnit(unitSys === 'metric' ? 'm' : 'ft');
    setView('calc');
  };

  const toggleUnitSystem = () => {
    const nextSys: UnitSystem = unitSys === 'metric' ? 'imperial' : 'metric';
    const fromDim: LenUnit = unitSys === 'metric' ? 'mm' : 'in';
    const toDim: LenUnit = nextSys === 'metric' ? 'mm' : 'in';
    const nextDims: Record<string, string> = {};
    for (const f of shape.fields) {
      const v = parseFloat(dims[f.key] ?? '') || 0;
      if (f.unitKind === 'count') nextDims[f.key] = dims[f.key] ?? '0';
      else nextDims[f.key] = String(Number(mmToLen(lenToMm(v, fromDim), toDim).toFixed(2)));
    }
    setDims(nextDims);
    const lMm = lenToMm(parseFloat(lengthInput) || 0, lenUnit);
    const nextLenUnit: LenUnit = nextSys === 'metric' ? 'm' : 'ft';
    setLenUnit(nextLenUnit);
    setLengthInput(String(Number(mmToLen(lMm, nextLenUnit).toFixed(2))));
    const p = parseFloat(pricePerUnit) || 0;
    if (p > 0) {
      setPricePerUnit(String(Number((nextSys === 'imperial' ? p / KG_TO_LB : p * KG_TO_LB).toFixed(2))));
    }
    const wt = parseFloat(targetWeightInput) || 0;
    if (wt > 0) {
      setTargetWeightInput(String(Number((nextSys === 'imperial' ? wt * KG_TO_LB : wt / KG_TO_LB).toFixed(2))));
    }
    setUnitSys(nextSys);
  };

  // Convert current inputs to mm / m / kg for calculation engine
  const result = useMemo(() => {
    const dimsMm: Record<string, number> = {};
    for (const f of shape.fields) {
      const v = parseFloat(dims[f.key] ?? '') || 0;
      dimsMm[f.key] = f.unitKind === 'count' ? v : lenToMm(v, dimUnit);
    }
    const lengthM = lenToMm(parseFloat(lengthInput) || 0, lenUnit) / 1000;
    const rawWt = parseFloat(targetWeightInput) || 0;
    const targetWeightKg = unitSys === 'metric' ? rawWt : rawWt / KG_TO_LB;
    const rawPrice = parseFloat(pricePerUnit) || 0;
    const pricePerKg = unitSys === 'metric' ? rawPrice : rawPrice * KG_TO_LB;
    return calculateSteelItem({
      shapeId,
      dimsMm,
      densityGcm3: parseFloat(customDensity) || activeMaterial.densityGcm3,
      mode: shape.isLinear ? calcMode : 'by_length',
      lengthM,
      targetWeightKg,
      qty: parseInt(qty, 10) || 1,
      pricePerKg,
      standardKgPerM,
      gratingClosed,
      gratingInterlock,
    });
  }, [shape, shapeId, dims, dimUnit, lengthInput, lenUnit, targetWeightInput, pricePerUnit, unitSys, customDensity, activeMaterial, calcMode, qty, standardKgPerM, gratingClosed, gratingInterlock]);

  const jobTotals = useMemo(() => {
    let totalKg = 0;
    let totalPaint = 0;
    let totalCost = 0;
    for (const it of job.items) {
      totalKg += it.weightKg;
      totalPaint += it.paintAreaM2;
      totalCost += it.cost;
    }
    return { totalKg, totalTon: totalKg / 1000, totalPaint, totalCost };
  }, [job.items]);

  const addToJob = () => {
    const dimsSummary = shape.fields
      .map((f) => `${f.symbol}=${dims[f.key] ?? 0}`)
      .join(' × ') + ` ${dimUnit}`;
    const lengthLabel = shape.isLinear
      ? unitSys === 'metric'
        ? `${result.pieceLengthM.toFixed(2)} م`
        : `${(result.pieceLengthM * M_TO_FT).toFixed(2)} ft`
      : '-';
    const item: SteelJobItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      shapeId,
      shapeName: shape.nameAr,
      label: selectedStandardName || shape.nameAr,
      materialName: activeMaterial.nameAr,
      dimsSummary: selectedStandardName ? `${selectedStandardName} (${dimsSummary})` : dimsSummary,
      lengthLabel,
      qty: Math.max(1, parseInt(qty, 10) || 1),
      weightKg: result.totalWeightKg,
      paintAreaM2: result.paintAreaM2,
      cost: result.totalCost,
      createdAt: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    };
    setJob((prev) => ({ ...prev, items: [item, ...prev.items] }));
    onToast(`تمت إضافة «${item.label}» لقائمة الحصر.`, 'success');
  };

  const exportJobCsv = () => {
    if (job.items.length === 0) {
      onToast('أضف عنصراً واحداً على الأقل للقائمة أولاً.', 'info');
      return;
    }
    const header = 'Item,Shape,Dimensions,Material,Length,Qty,Weight_KG,Paint_M2,Cost\n';
    const body = job.items
      .map((it) =>
        [it.label, it.shapeName, `"${it.dimsSummary}"`, it.materialName, it.lengthLabel, it.qty, it.weightKg.toFixed(3), it.paintAreaM2.toFixed(2), it.cost.toFixed(2)].join(',')
      )
      .join('\n');
    const footer = `\nTOTAL,,,,,,${jobTotals.totalKg.toFixed(3)},${jobTotals.totalPaint.toFixed(2)},${jobTotals.totalCost.toFixed(2)}`;
    downloadTextFile(`steel-takeoff-${job.jobName.replace(/\s+/g, '_')}.csv`, header + body + footer, 'text/csv;charset=utf-8');
    onToast('تم تصدير قائمة حصر الستيل بصيغة CSV.', 'success');
  };

  const saveJobToFiles = () => {
    if (job.items.length === 0) {
      onSaveRecord({
        type: 'boq',
        title: `حصر ستيل - ${selectedStandardName || shape.nameAr}`,
        summary: `${formatNumber(result.totalWeightKg)} كجم (${formatNumber(result.totalTon, 3)} طن)`,
        details: `${activeMaterial.nameAr} | الكمية: ${qty} | دهان: ${formatNumber(result.paintAreaM2)} م²${result.totalCost > 0 ? ` | التكلفة: ${formatNumber(result.totalCost)}` : ''}`,
      });
      onToast('تم حفظ الحصر في ملفاتي.', 'success');
      return;
    }
    onSaveRecord({
      type: 'boq',
      title: `حصر ستيل - ${job.jobName} (${job.items.length} بند)`,
      summary: `${formatNumber(jobTotals.totalKg)} كجم (${formatNumber(jobTotals.totalTon, 3)} طن)`,
      details: `مساحة الدهان: ${formatNumber(jobTotals.totalPaint)} م²${jobTotals.totalCost > 0 ? ` | التكلفة: ${formatNumber(jobTotals.totalCost)}` : ''}`,
    });
    onToast('تم حفظ قائمة حصر الستيل في ملفاتي.', 'success');
  };

  // Standard catalog groups for active shape
  const standardGroups = shape.hasStandards === 'beam'
    ? BEAM_STANDARDS
    : shape.hasStandards === 'channel'
      ? CHANNEL_STANDARDS
      : shape.hasStandards === 'pipe'
        ? PIPE_STANDARDS
        : [];
  const activeGroup = standardGroups.find((g) => g.id === catalogFamily) || standardGroups[0];

  const applyBeamStandard = (name: string, h: number, b: number, tw: number, tf: number, kgPerM: number) => {
    const f = (v: number) => String(Number(mmToLen(v, dimUnit).toFixed(2)));
    setDims({ h: f(h), b: f(b), tw: f(tw), tf: f(tf) });
    setSelectedStandardName(name);
    setStandardKgPerM(kgPerM);
    setShowCatalog(false);
    onToast(`تم تحميل مقاس ${name} (${kgPerM} كجم/م).`, 'success');
  };

  const applyPipeStandard = (name: string, d: number, t: number, kgPerM: number) => {
    const f = (v: number) => String(Number(mmToLen(v, dimUnit).toFixed(2)));
    setDims({ d: f(d), t: f(t) });
    setSelectedStandardName(`CHS ${name}`);
    setStandardKgPerM(kgPerM);
    setShowCatalog(false);
    onToast(`تم تحميل ماسورة ${name} (${kgPerM} كجم/م).`, 'success');
  };

  const displayWt = (kg: number) => (unitSys === 'metric' ? `${formatNumber(kg, 3)} كجم` : `${formatNumber(kg * KG_TO_LB, 2)} lb`);
  const displayLen = (m: number) => (unitSys === 'metric' ? `${formatNumber(m, 3)} م` : `${formatNumber(m * M_TO_FT, 3)} ft`);

  return (
    <div className="space-y-4">
      {/* Sub-navigation: Shapes | Calculator | Job List */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setView('grid')}
          className={`min-h-[42px] rounded-xl text-xs font-display font-bold cursor-pointer ${
            view === 'grid' ? 'gold-btn' : 'gold-outline-btn'
          }`}
        >
          الأشكال ({STEEL_SHAPES.length})
        </button>
        <button
          type="button"
          onClick={() => setView('calc')}
          className={`min-h-[42px] rounded-xl text-xs font-display font-bold cursor-pointer truncate px-2 ${
            view === 'calc' ? 'gold-btn' : 'gold-outline-btn'
          }`}
        >
          الحاسبة · {shape.nameAr}
        </button>
        <button
          type="button"
          onClick={() => setView('job')}
          className={`min-h-[42px] rounded-xl text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
            view === 'job' ? 'gold-btn' : 'gold-outline-btn'
          }`}
        >
          <ListChecks className="w-4 h-4 shrink-0" />
          <span>الإجماليات ({job.items.length})</span>
        </button>
      </div>

      {/* 1) 20 Steel Shapes Visual Grid */}
      {view === 'grid' && (
        <div className="gold-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-[#fae8b2]">اختار شكل قطاع الستيل</h2>
              <p className="text-[11px] text-[#bfb191]">20 شكل معدني مع جداول مقاسات عالمية وحساب الوزن والدهان والتكلفة أوفلاين</p>
            </div>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
            {STEEL_SHAPES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => selectShape(s.id)}
                className={`rounded-2xl p-2.5 flex flex-col items-center justify-center text-center border transition-colors cursor-pointer min-h-[104px] ${
                  shapeId === s.id
                    ? 'bg-[#e2b859]/15 border-[#e2b859]/65'
                    : 'bg-[#0b0906] border-[#e2b859]/20 hover:border-[#e2b859]/50'
                }`}
              >
                <SteelShapeIcon id={s.id} className="w-11 h-11 mb-1.5" />
                <span className="font-display font-bold text-xs text-[#faf4e6] leading-tight">{s.nameAr}</span>
                <span className="text-[9px] font-mono text-[#a69878] mt-0.5">{s.nameEn}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2) Interactive Calculator View */}
      {view === 'calc' && (
        <div className="space-y-4">
          <div className="gold-card rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setView('grid')}
                className="text-xs text-[#e2b859] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>تغيير الشكل</span>
              </button>
              <button
                type="button"
                onClick={toggleUnitSystem}
                className="min-h-[32px] px-3 rounded-lg bg-[#1a150b] border border-[#e2b859]/40 text-[11px] font-mono font-bold text-[#fae8b2] cursor-pointer"
              >
                {unitSys === 'metric' ? 'MM · M · KG' : 'IN · FT · LB'}
              </button>
            </div>

            {/* Header: Blueprint diagram + Material + Mode + Standards */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
              <SteelSectionDiagram shapeId={shapeId} />
              <div className="w-full min-w-0 flex-1 space-y-2.5">
                {shape.hasStandards && (
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogFamily(standardGroups[0]?.id || '');
                      setCatalogSearch('');
                      setShowCatalog(true);
                    }}
                    className="gold-outline-btn w-full min-h-[38px] px-3 rounded-xl text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-[#e2b859]" />
                    <span>
                      {selectedStandardName
                        ? `مقاس قياسي: ${selectedStandardName}`
                        : `اختيار مقاس قياسي (${shape.hasStandards === 'beam' ? 'IPE/HEA/HEB/IPN' : shape.hasStandards === 'channel' ? 'UPN/UPE/PFC' : 'ASME/EN'})`}
                    </span>
                  </button>
                )}

                <div className="grid grid-cols-[minmax(0,1fr)_82px] gap-2">
                  <select
                    value={materialId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setMaterialId(nextId);
                      const mat = STEEL_MATERIALS.find((m) => m.id === nextId);
                      if (mat) setCustomDensity(String(mat.densityGcm3));
                    }}
                    className="surface-input w-full min-w-0 h-10 rounded-xl px-2.5 text-xs"
                  >
                    {STEEL_MATERIALS.map((m) => (
                      <option key={m.id} value={m.id}>{m.nameAr}</option>
                    ))}
                  </select>
                  <label className="relative">
                    <input
                      type="number"
                      step="0.01"
                      value={customDensity}
                      onChange={(e) => setCustomDensity(e.target.value)}
                      dir="ltr"
                      title="الكثافة g/cm³"
                      className="surface-input w-full min-w-0 h-10 rounded-xl px-2 font-mono text-xs text-center"
                    />
                  </label>
                </div>
                <p className="text-[10px] text-[#96896d]">
                  الكثافة: {customDensity} g/cm³
                  {result.kgPerM !== null && (
                    <> · الوزن النظري: <span className="font-mono text-[#fae8b2]" dir="ltr">{result.kgPerM.toFixed(2)} kg/m</span></>
                  )}
                </p>

                {shape.isLinear && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCalcMode('by_length')}
                      className={`h-9 rounded-lg text-xs font-display font-bold border cursor-pointer ${
                        calcMode === 'by_length'
                          ? 'bg-[#e2b859] text-[#140f05] border-[#e2b859]'
                          : 'bg-[#0e0b07] text-[#e8d9b5] border-[#e2b859]/25'
                      }`}
                    >
                      حساب بالطول
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalcMode('by_weight')}
                      className={`h-9 rounded-lg text-xs font-display font-bold border cursor-pointer ${
                        calcMode === 'by_weight'
                          ? 'bg-[#e2b859] text-[#140f05] border-[#e2b859]'
                          : 'bg-[#0e0b07] text-[#e8d9b5] border-[#e2b859]/25'
                      }`}
                    >
                      حساب بالوزن
                    </button>
                  </div>
                )}

                {shapeId === 'grating' && (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#e8d9b5]">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={gratingInterlock} onChange={(e) => setGratingInterlock(e.target.checked)} className="accent-[#e2b859]" />
                      <span>معشّق (Interlock)</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={gratingClosed} onChange={(e) => setGratingClosed(e.target.checked)} className="accent-[#e2b859]" />
                      <span>إطار مقفول (Closed)</span>
                    </label>
                  </div>
                )}
              </div>
            </div>

            {/* Dimension Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#e2b859]/15">
              {shape.fields.map((f) => (
                <div key={f.key} className="space-y-1 min-w-0">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#bfb191]">
                      {f.labelAr} <span className="font-mono text-[#e2b859]" dir="ltr">({f.symbol})</span>
                    </span>
                    <span className="font-mono text-[10px] text-[#96896d]">
                      {f.unitKind === 'count' ? 'عدد' : dimUnit}
                    </span>
                  </div>
                  <input
                    type="number"
                    step="any"
                    value={dims[f.key] ?? ''}
                    onChange={(e) => {
                      setDims((prev) => ({ ...prev, [f.key]: e.target.value }));
                      if (selectedStandardName) {
                        setSelectedStandardName(null);
                        setStandardKgPerM(null);
                      }
                    }}
                    dir="ltr"
                    className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm"
                  />
                  {f.quickValues && unitSys === 'metric' && (
                    <div className="flex gap-1 overflow-x-auto pb-0.5">
                      {f.quickValues.map((qv) => (
                        <button
                          key={qv}
                          type="button"
                          onClick={() => {
                            setDims((prev) => ({ ...prev, [f.key]: String(qv) }));
                            setSelectedStandardName(null);
                            setStandardKgPerM(null);
                          }}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono shrink-0 cursor-pointer border ${
                            Number(dims[f.key]) === qv
                              ? 'bg-[#e2b859] text-[#140f05] border-[#e2b859] font-bold'
                              : 'bg-[#0e0b07] text-[#cbb88c] border-[#e2b859]/20'
                          }`}
                        >
                          {qv}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {/* Length or Target Weight */}
              {shape.isLinear && calcMode === 'by_length' && (
                <div className="space-y-1 min-w-0">
                  <span className="text-xs text-[#bfb191] block">الطول (L)</span>
                  <div className="grid grid-cols-[minmax(0,1fr)_72px] gap-1.5">
                    <input
                      type="number"
                      step="any"
                      value={lengthInput}
                      onChange={(e) => setLengthInput(e.target.value)}
                      dir="ltr"
                      className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm"
                    />
                    <select
                      value={lenUnit}
                      onChange={(e) => setLenUnit(e.target.value as LenUnit)}
                      className="surface-input h-10 rounded-xl px-1.5 text-xs font-mono"
                    >
                      <option value="mm">mm</option>
                      <option value="cm">cm</option>
                      <option value="m">m</option>
                      <option value="in">in</option>
                      <option value="ft">ft</option>
                    </select>
                  </div>
                </div>
              )}

              {shape.isLinear && calcMode === 'by_weight' && (
                <div className="space-y-1 min-w-0">
                  <span className="text-xs text-[#e2b859] font-display font-bold block">
                    الوزن المطلوب للقطعة ({unitSys === 'metric' ? 'كجم' : 'lb'})
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={targetWeightInput}
                    onChange={(e) => setTargetWeightInput(e.target.value)}
                    dir="ltr"
                    className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm border-[#e2b859]/50"
                  />
                </div>
              )}

              <div className="space-y-1 min-w-0">
                <span className="text-xs text-[#bfb191] block">الكمية (عدد القطع)</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  dir="ltr"
                  className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm"
                />
              </div>

              <div className="space-y-1 min-w-0">
                <span className="text-xs text-[#bfb191] block">
                  سعر الـ {unitSys === 'metric' ? '1 كجم' : '1 lb'} (اختياري)
                </span>
                <input
                  type="number"
                  step="any"
                  value={pricePerUnit}
                  onChange={(e) => setPricePerUnit(e.target.value)}
                  dir="ltr"
                  className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm"
                />
              </div>
            </div>
          </div>

          {/* Instant Result Panel */}
          <div className="gold-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/40 p-3">
                <p className="text-[11px] text-[#bfb191]">
                  {calcMode === 'by_weight' && shape.isLinear ? 'الطول الإجمالي' : 'الوزن الإجمالي'}
                </p>
                <p className="font-mono font-bold text-base sm:text-lg text-[#fae8b2] tabular-nums mt-0.5" dir="ltr">
                  {calcMode === 'by_weight' && shape.isLinear
                    ? displayLen(result.totalLengthM)
                    : displayWt(result.totalWeightKg)}
                </p>
                {!(calcMode === 'by_weight' && shape.isLinear) && (
                  <p className="text-[10px] font-mono text-[#e2b859] mt-0.5" dir="ltr">
                    {formatNumber(result.totalTon, 3)} ton
                  </p>
                )}
              </div>

              <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                <p className="text-[11px] text-[#bfb191]">
                  {calcMode === 'by_weight' && shape.isLinear ? 'طول القطعة' : 'وزن القطعة'}
                </p>
                <p className="font-mono font-bold text-base text-[#faf4e6] tabular-nums mt-0.5" dir="ltr">
                  {calcMode === 'by_weight' && shape.isLinear
                    ? displayLen(result.pieceLengthM)
                    : displayWt(result.pieceWeightKg)}
                </p>
              </div>

              <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                <p className="text-[11px] text-[#bfb191] flex items-center justify-center gap-1">
                  <Paintbrush className="w-3 h-3 text-[#e2b859]" />
                  <span>مساحة الدهان</span>
                </p>
                <p className="font-mono font-bold text-base text-[#7dd3fc] tabular-nums mt-0.5" dir="ltr">
                  {formatNumber(result.paintAreaM2, 2)} m²
                </p>
              </div>

              <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                <p className="text-[11px] text-[#bfb191]">التكلفة</p>
                <p className="font-mono font-bold text-base text-emerald-300 tabular-nums mt-0.5" dir="ltr">
                  {result.totalCost > 0 ? formatNumber(result.totalCost, 2) : '—'}
                </p>
                {result.totalCost > 0 && Number(qty) > 1 && (
                  <p className="text-[10px] font-mono text-[#96896d]" dir="ltr">
                    للقطعة: {formatNumber(result.pieceCost, 2)}
                  </p>
                )}
              </div>
            </div>

            {result.breakdown && (
              <p className="text-[11px] font-mono text-[#e8d9b5] bg-[#0a0805] rounded-xl border border-[#e2b859]/20 p-2.5 text-center leading-relaxed">
                {result.breakdown}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={addToJob}
                className="gold-btn min-h-[46px] rounded-xl text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة لقائمة الحصر ({job.items.length})</span>
              </button>
              <button
                type="button"
                onClick={saveJobToFiles}
                className="gold-outline-btn min-h-[46px] rounded-xl text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>حفظ في ملفاتي</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3) Persistent Whole-Job List (Favorites / Totals) */}
      {view === 'job' && (
        <div className="space-y-4">
          <div className="gold-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={job.jobName}
                onChange={(e) => setJob((prev) => ({ ...prev, jobName: e.target.value }))}
                placeholder="اسم المشروع (مثال: هنجر 1)"
                className="surface-input flex-1 min-w-[160px] h-10 rounded-xl px-3 text-sm font-display font-bold"
              />
              <button
                type="button"
                onClick={() => setUnitSys((u) => (u === 'metric' ? 'imperial' : 'metric'))}
                className="h-10 px-3 rounded-xl bg-[#1a150b] border border-[#e2b859]/40 text-xs font-mono font-bold text-[#fae8b2] cursor-pointer"
              >
                {unitSys === 'metric' ? 'KG / طن' : 'LB'}
              </button>
              <button
                type="button"
                onClick={exportJobCsv}
                className="gold-outline-btn h-10 px-3 rounded-xl text-xs flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>

            {job.items.length === 0 ? (
              <div className="text-center py-8 text-xs text-[#bfb191] space-y-2">
                <p>القائمة فاضية — اختار أي شكل من «الأشكال» واضغط «إضافة لقائمة الحصر» عشان يجمعلك إجمالي المشروع كله.</p>
                <button type="button" onClick={() => setView('grid')} className="gold-btn px-4 h-9 rounded-xl text-xs cursor-pointer">
                  تصفّح الـ 20 شكل
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {job.items.map((it) => (
                  <div
                    key={it.id}
                    className="rounded-xl bg-[#0b0906] border border-[#e2b859]/20 p-3 flex items-center gap-3"
                  >
                    <SteelShapeIcon id={it.shapeId} className="w-10 h-10 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-sm text-[#fae8b2] truncate">{it.label}</span>
                        <span className="text-[10px] text-[#96896d] shrink-0">{it.createdAt}</span>
                      </div>
                      <p className="text-[11px] font-mono text-[#bfb191] truncate" dir="ltr">
                        {it.dimsSummary} · {it.materialName}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono mt-1">
                        <span className="text-[#faf4e6]">الكمية: {it.qty}</span>
                        {it.lengthLabel !== '-' && <span className="text-[#e8d9b5]">الطول: {it.lengthLabel}</span>}
                        <span className="text-[#e2b859] font-bold">{displayWt(it.weightKg)}</span>
                        <span className="text-[#7dd3fc]">دهان: {it.paintAreaM2.toFixed(1)} م²</span>
                        {it.cost > 0 && <span className="text-emerald-300">{formatNumber(it.cost, 2)}</span>}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setJob((prev) => ({ ...prev, items: prev.items.filter((x) => x.id !== it.id) }))}
                      className="text-[#96896d] hover:text-red-400 p-2 cursor-pointer shrink-0"
                      aria-label="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {job.items.length > 0 && (
            <div className="gold-card rounded-2xl p-4 space-y-3 border-[#e2b859]/50">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div>
                  <p className="text-[11px] text-[#bfb191]">إجمالي الوزن</p>
                  <p className="font-mono font-bold text-base text-[#fae8b2] tabular-nums" dir="ltr">
                    {displayWt(jobTotals.totalKg)}
                  </p>
                  <p className="text-[10px] font-mono text-[#e2b859]" dir="ltr">{jobTotals.totalTon.toFixed(3)} طن</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#bfb191]">إجمالي الدهان</p>
                  <p className="font-mono font-bold text-base text-[#7dd3fc] tabular-nums" dir="ltr">
                    {jobTotals.totalPaint.toFixed(2)} m²
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#bfb191]">إجمالي التكلفة</p>
                  <p className="font-mono font-bold text-base text-emerald-300 tabular-nums" dir="ltr">
                    {jobTotals.totalCost > 0 ? formatNumber(jobTotals.totalCost, 2) : '—'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={saveJobToFiles}
                  className="gold-btn min-h-[44px] rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>حفظ الإجمالي</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setJob((prev) => ({ ...prev, items: [] }));
                    onToast('تم مسح القائمة.', 'info');
                  }}
                  className="min-h-[44px] rounded-xl border border-red-500/40 text-red-300 text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-red-950/30"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>مسح الكل</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Searchable Standard Profiles Modal */}
      {showCatalog && activeGroup && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-xs p-3 sm:p-5" dir="rtl">
          <div className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl bg-[#110e09] border border-[#e2b859]/55 shadow-2xl overflow-hidden">
            <div className="p-3.5 border-b border-[#e2b859]/25 flex items-center justify-between gap-2">
              <h3 className="font-display font-extrabold text-sm sm:text-base text-[#fae8b2]">
                جدول المقاسات العالمية القياسية
              </h3>
              <button
                type="button"
                onClick={() => setShowCatalog(false)}
                className="w-8 h-8 rounded-lg bg-white/5 text-[#cbb88c] flex items-center justify-center cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 space-y-2.5 border-b border-[#e2b859]/15">
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {standardGroups.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setCatalogFamily(g.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold shrink-0 cursor-pointer border ${
                      activeGroup.id === g.id
                        ? 'bg-[#e2b859] text-[#140f05] border-[#e2b859]'
                        : 'bg-[#1a150b] text-[#e8d9b5] border-[#e2b859]/25'
                    }`}
                  >
                    {g.label} <span className="opacity-70 text-[10px]">({g.standard})</span>
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-[#96896d] absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="ابحث عن المقاس (مثال: 200 أو 3&quot;)..."
                  className="surface-input w-full h-10 rounded-xl pr-9 pl-3 text-xs"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#e2b859]/10">
              {shape.hasStandards === 'pipe'
                ? (activeGroup.rows as Array<{ name: string; d: number; t: number; sch: string; kgPerM: number }>)
                    .filter((r) => r.name.toLowerCase().includes(catalogSearch.toLowerCase()) || String(r.d).includes(catalogSearch))
                    .map((r) => (
                      <button
                        key={r.name}
                        type="button"
                        onClick={() => applyPipeStandard(r.name, r.d, r.t, r.kgPerM)}
                        className="w-full px-4 py-2.5 hover:bg-[#e2b859]/12 flex items-center justify-between gap-2 text-right cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="font-mono font-bold text-xs text-[#fae8b2]" dir="ltr">{r.name}</p>
                          <p className="text-[10px] font-mono text-[#bfb191]" dir="ltr">OD {r.d} × {r.t} mm · {r.sch}</p>
                        </div>
                        <span className="font-mono text-xs font-bold text-[#e2b859] shrink-0" dir="ltr">
                          {r.kgPerM.toFixed(2)} kg/m
                        </span>
                      </button>
                    ))
                : (activeGroup.rows as Array<{ name: string; h: number; b: number; tw: number; tf: number; kgPerM: number }>)
                    .filter((r) => r.name.toLowerCase().includes(catalogSearch.toLowerCase()) || String(r.h).includes(catalogSearch))
                    .map((r) => (
                      <button
                        key={r.name}
                        type="button"
                        onClick={() => applyBeamStandard(r.name, r.h, r.b, r.tw, r.tf, r.kgPerM)}
                        className="w-full px-4 py-2.5 hover:bg-[#e2b859]/12 flex items-center justify-between gap-2 text-right cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="font-mono font-bold text-xs text-[#fae8b2]" dir="ltr">{r.name}</p>
                          <p className="text-[10px] font-mono text-[#bfb191]" dir="ltr">{r.h}×{r.b}×{r.tw}×{r.tf} mm</p>
                        </div>
                        <span className="font-mono text-xs font-bold text-[#e2b859] shrink-0" dir="ltr">
                          {r.kgPerM.toFixed(2)} kg/m
                        </span>
                      </button>
                    ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
