import React, { useEffect, useState } from 'react';
import {
  Menu,
  X,
  Home,
  HardHat,
  Camera,
  MapPin,
  MoreHorizontal,
  Crown,
  Bot,
  Compass,
  FolderOpen,
  Settings,
  ScanText,
  Sparkles,
  Info,
  Image as ImageIcon,
  BookOpenCheck,
} from 'lucide-react';
import {
  AppSettings,
  CadFileRecord,
  ContractorProject,
  GpsPoint,
  SavedRecord,
  ScreenId,
} from './types';
import {
  downloadTextFile,
  loadCadFiles,
  loadGpsPoints,
  loadProjects,
  loadRecords,
  loadSettings,
  saveCadFiles,
  saveGpsPoints,
  saveProjects,
  saveRecords,
  saveSettings,
} from './utils/storage';
import { LAST_SCREEN_KEY } from './utils/cadWorkspaceDb';
import { AutoCadEmblem, PortraitAvatar, ToastBanner, ToastMessage } from './components/UiPrimitives';
import { SplashScreen } from './components/SplashAndLockScreens';
import {
  AboutScreen,
  EngineeringDepartment,
  FeaturesScreen,
  HomeDashboard,
} from './components/HomeAndSections';
import { AreaCalculatorScreen, UnitConverterScreen } from './components/AreaAndUnitsTools';
import { BoqCalculatorScreen, LevelsSurveyScreen } from './components/BoqAndLevelsTools';
import { CivilToolsScreen } from './components/CivilAndAutoCad';
import { AutoCadStudioScreen } from './components/AutoCadStudio';
import { AiAssistantScreen, CameraOcrScreen } from './components/AiCameraOcrScreens';
import {
  FilesManagerScreen,
  PdfReportScreen,
  ProjectsScreen,
  SettingsScreen,
} from './components/GpsProjectsFilesScreens';
import { GpsAndSdrSuiteScreen } from './components/GpsAndSdrSuite';
import { SurveyingLibraryScreen } from './components/SurveyingLibrary';
import { SurveyWorksScreen } from './components/SurveyWorksScreen';
import { LispLibraryScreen } from './components/LispLibrary';
import { AppGuideScreen } from './components/AppGuideScreen';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [records, setRecords] = useState<SavedRecord[]>(() => loadRecords());
  const [gpsPoints, setGpsPoints] = useState<GpsPoint[]>(() => loadGpsPoints());
  const [projects, setProjects] = useState<ContractorProject[]>(() => loadProjects());
  const [cadFiles, setCadFiles] = useState<CadFileRecord[]>(() => loadCadFiles());

  const [screen, setScreen] = useState<ScreenId>(() => {
    try {
      const saved = window.localStorage.getItem(LAST_SCREEN_KEY) as ScreenId | null;
      const valid: ScreenId[] = [
        'home', 'autocad', 'gps', 'engineering', 'civil', 'area', 'units',
        'boq', 'levels', 'surveylib', 'surveyworks', 'lisp', 'camera', 'ocr',
        'ai', 'files', 'projects', 'pdf', 'settings', 'guide', 'features', 'about',
      ];
      if (saved && valid.includes(saved)) return saved;
    } catch {
      /* ignore */
    }
    return 'home';
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [pendingCadDxf, setPendingCadDxf] = useState<{ text: string; name: string } | null>(null);

  const showToast = (text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    setToast({ id: Date.now(), text, tone });
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Desktop keyboard shortcuts (Alt+1..6, Alt+L)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === '1') setScreen('home');
      else if (e.key === '2') setScreen('autocad');
      else if (e.key === '3') setScreen('gps');
      else if (e.key === '4') setScreen('engineering');
      else if (e.key === '5') setScreen('civil');
      else if (e.key === '6') setScreen('ai');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const updateSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const addRecord = (r: Omit<SavedRecord, 'id' | 'createdAt'>) => {
    const next: SavedRecord[] = [
      { ...r, id: String(Date.now()), createdAt: new Date().toISOString() },
      ...records,
    ];
    setRecords(next);
    saveRecords(next);
  };

  const deleteRecord = (id: string) => {
    const next = records.filter((r) => r.id !== id);
    setRecords(next);
    saveRecords(next);
    showToast('تم حذف السجل.', 'info');
  };

  const addGpsPoint = (p: GpsPoint) => {
    const next = [p, ...gpsPoints];
    setGpsPoints(next);
    saveGpsPoints(next);
  };

  const deleteGpsPoint = (id: string) => {
    const next = gpsPoints.filter((p) => p.id !== id);
    setGpsPoints(next);
    saveGpsPoints(next);
    showToast('تم حذف النقطة.', 'info');
  };

  const updateProjects = (items: ContractorProject[]) => {
    setProjects(items);
    saveProjects(items);
  };

  const addCadFile = (f: CadFileRecord) => {
    const next = [f, ...cadFiles.filter((x) => x.id !== f.id)].slice(0, 25);
    setCadFiles(next);
    saveCadFiles(next);
  };

  const deleteCadFile = (id: string) => {
    const next = cadFiles.filter((x) => x.id !== id);
    setCadFiles(next);
    saveCadFiles(next);
    showToast('تم حذف المخطط.', 'info');
  };

  const openDxfInStudio = (dxfText: string, name: string) => {
    setPendingCadDxf({ text: dxfText, name });
    setScreen('autocad');
  };

  const handleExportAll = () => {
    const backup = JSON.stringify(
      { settings, records, gpsPoints, projects, cadFiles, exportedAt: new Date().toISOString() },
      null,
      2
    );
    downloadTextFile('alaa-ai-full-backup.json', backup, 'application/json');
    showToast('تم تصدير النسخة الاحتياطية الكاملة للهاتف.', 'success');
  };

  const handleImportAll = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      if (data.settings) updateSettings({ ...settings, ...data.settings });
      if (Array.isArray(data.records)) { setRecords(data.records); saveRecords(data.records); }
      if (Array.isArray(data.gpsPoints)) { setGpsPoints(data.gpsPoints); saveGpsPoints(data.gpsPoints); }
      if (Array.isArray(data.projects)) updateProjects(data.projects);
      if (Array.isArray(data.cadFiles)) { setCadFiles(data.cadFiles); saveCadFiles(data.cadFiles); }
      showToast('تمت استعادة النسخة الاحتياطية بنجاح.', 'success');
    } catch {
      showToast('تعذر قراءة ملف النسخة الاحتياطية.', 'error');
    }
  };

  const handleClearAll = () => {
    setRecords([]); saveRecords([]);
    setGpsPoints([]); saveGpsPoints([]);
    setCadFiles([]); saveCadFiles([]);
    showToast('تم مسح السجلات المحفوظة.', 'info');
  };

  const navigate = (next: ScreenId) => {
    setScreen(next);
    if (next !== 'splash' && next !== 'lock') {
      try { window.localStorage.setItem(LAST_SCREEN_KEY, next); } catch { /* ignore */ }
    }
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (screen !== 'splash' && screen !== 'lock') {
      try { window.localStorage.setItem(LAST_SCREEN_KEY, screen); } catch { /* ignore */ }
    }
  }, [screen]);

  if (screen === 'splash') {
    return (
      <>
        <SplashScreen onEnter={() => navigate('home')} />
        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  if (screen === 'autocad') {
    return (
      <>
        <AutoCadStudioScreen
          cadFiles={cadFiles}
          initialDxf={pendingCadDxf?.text ?? null}
          initialName={pendingCadDxf?.name ?? null}
          onConsumeInitial={() => setPendingCadDxf(null)}
          onAddCadFile={addCadFile}
          onBack={() => navigate('home')}
          onToast={showToast}
        />
        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  const sidebarItems: Array<{ id: ScreenId; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'الرئيسية', icon: <Home className="w-4 h-4" /> },
    { id: 'autocad', label: 'AutoCAD Studio', icon: <AutoCadEmblem size={18} /> },
    { id: 'gps', label: 'GPS ومحول SDR', icon: <MapPin className="w-4 h-4" /> },
    { id: 'engineering', label: 'قسم الهندسة', icon: <HardHat className="w-4 h-4" /> },
    { id: 'civil', label: 'Civil Tools', icon: <Compass className="w-4 h-4" /> },
    { id: 'camera', label: 'الكاميرا الذكية', icon: <Camera className="w-4 h-4" /> },
    { id: 'ocr', label: 'استخراج النصوص OCR', icon: <ScanText className="w-4 h-4" /> },
    { id: 'ai', label: 'الذكاء الاصطناعي', icon: <Bot className="w-4 h-4" /> },
    { id: 'files', label: 'ملفاتي', icon: <FolderOpen className="w-4 h-4" /> },
    { id: 'settings', label: 'الإعدادات', icon: <Settings className="w-4 h-4" /> },
    { id: 'guide', label: 'دليل التطبيق والشرح', icon: <BookOpenCheck className="w-4 h-4" /> },
    { id: 'features', label: 'مميزات التطبيق', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'about', label: 'حول التطبيق', icon: <Info className="w-4 h-4" /> },
  ];

  const mobileTabs: Array<{ id: ScreenId | 'menu'; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'الرئيسية', icon: <Home className="w-5 h-5" /> },
    { id: 'engineering', label: 'الهندسة', icon: <HardHat className="w-5 h-5" /> },
    { id: 'autocad', label: 'AutoCAD', icon: <AutoCadEmblem size={22} /> },
    { id: 'gps', label: 'GPS/SDR', icon: <MapPin className="w-5 h-5" /> },
    { id: 'menu', label: 'المزيد', icon: <MoreHorizontal className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen w-full overflow-x-clip flex bg-[#060605] text-[#faf4e6]">
      {/* Desktop Permanent RTL Sidebar Rail */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 shrink-0 border-l border-[#e2b859]/20 bg-[#0a0906] sticky top-0 h-screen">
        <div className="p-5 border-b border-[#e2b859]/18 flex items-center gap-3">
          <PortraitAvatar size={44} rounded="xl" />
          <div className="min-w-0">
            <p className="font-display font-bold text-base gold-text-gradient truncate">
              العبقري العربي
            </p>
            <p className="text-xs text-[#e2b859] font-display font-semibold">علاء AI</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {sidebarItems.map((item) => {
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full min-h-[42px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-display transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#e2b859]/18 text-[#fae8b2] border border-[#e2b859]/45 font-bold'
                    : 'text-[#ece1c6] hover:bg-[#16130d] border border-transparent'
                }`}
              >
                <span className={active ? 'text-[#f3d78a]' : 'text-[#e2b859]/80'}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#e2b859]/18 space-y-2">
          <PWAInstallButton variant="button" onToast={showToast} />
          <button
            type="button"
            onClick={() => navigate('splash')}
            className="gold-outline-btn w-full min-h-[38px] rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>شاشة البداية</span>
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 w-full overflow-x-clip">
        {/* Compact Mobile Top Header */}
        <header className="no-print lg:hidden sticky top-0 z-30 w-full h-14 px-3 flex items-center justify-between gap-2 bg-[#090806]/95 backdrop-blur-md border-b border-[#e2b859]/20">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#e2b859] cursor-pointer"
            aria-label="القائمة"
          >
            <Menu className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center gap-2 font-display font-bold text-base gold-text-gradient truncate whitespace-nowrap cursor-pointer"
          >
            <PortraitAvatar size={30} rounded="full" className="border-[#e2b859]" />
            <span className="truncate">العبقري العربي - علاء AI</span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <PWAInstallButton variant="icon" onToast={showToast} />
            <button
              type="button"
              onClick={() => navigate('features')}
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#e2b859] cursor-pointer"
              aria-label="مميزات التطبيق"
            >
              <Crown className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Active Screen Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10">
          {screen === 'home' && (
            <HomeDashboard
              settings={settings}
              savedCount={records.length}
              gpsCount={gpsPoints.length}
              projectsCount={projects.length}
              onNavigate={navigate}
              onToast={showToast}
            />
          )}

          {screen === 'engineering' && (
            <EngineeringDepartment onBack={() => navigate('home')} onNavigate={navigate} />
          )}

          {screen === 'area' && (
            <AreaCalculatorScreen
              onBack={() => navigate('engineering')}
              onSaveRecord={addRecord}
              onToast={showToast}
            />
          )}

          {screen === 'units' && (
            <UnitConverterScreen
              onBack={() => navigate('engineering')}
              onSaveRecord={addRecord}
              onToast={showToast}
            />
          )}

          {screen === 'boq' && (
            <BoqCalculatorScreen
              onBack={() => navigate('engineering')}
              onSaveRecord={addRecord}
              onToast={showToast}
            />
          )}

          {screen === 'levels' && (
            <LevelsSurveyScreen
              onBack={() => navigate('engineering')}
              onSaveRecord={addRecord}
              onToast={showToast}
            />
          )}

          {screen === 'pdf' && (
            <PdfReportScreen
              settings={settings}
              records={records}
              gpsPoints={gpsPoints}
              onBack={() => navigate('engineering')}
            />
          )}

          {screen === 'projects' && (
            <ProjectsScreen
              projects={projects}
              onSaveProjects={updateProjects}
              onBack={() => navigate('engineering')}
              onToast={showToast}
            />
          )}

          {screen === 'gps' && (
            <GpsAndSdrSuiteScreen
              points={gpsPoints}
              onAddPoint={addGpsPoint}
              onDeletePoint={deleteGpsPoint}
              onOpenDxfInStudio={openDxfInStudio}
              onBack={() => navigate('home')}
              onToast={showToast}
            />
          )}

          {screen === 'civil' && (
            <CivilToolsScreen
              onBack={() => navigate('home')}
              onNavigate={navigate}
              onSaveRecord={addRecord}
              onToast={showToast}
            />
          )}

          {screen === 'camera' && (
            <CameraOcrScreen
              mode="camera"
              onBack={() => navigate('home')}
              onSaveRecord={addRecord}
              onToast={showToast}
            />
          )}

          {screen === 'ocr' && (
            <CameraOcrScreen
              mode="ocr"
              onBack={() => navigate('home')}
              onSaveRecord={addRecord}
              onToast={showToast}
            />
          )}

          {screen === 'ai' && (
            <AiAssistantScreen
              onBack={() => navigate('home')}
              onSaveRecord={addRecord}
              onToast={showToast}
            />
          )}

          {screen === 'files' && (
            <FilesManagerScreen
              records={records}
              cadFiles={cadFiles}
              onDeleteRecord={deleteRecord}
              onDeleteCadFile={deleteCadFile}
              onOpenCadInStudio={(f) => {
                if (f.content) openDxfInStudio(f.content, f.name);
                else navigate('autocad');
              }}
              onBack={() => navigate('home')}
              onToast={showToast}
            />
          )}

          {screen === 'settings' && (
            <SettingsScreen
              settings={settings}
              onSaveSettings={updateSettings}
              onClearAll={handleClearAll}
              onExportAll={handleExportAll}
              onImportAll={handleImportAll}
              onBack={() => navigate('home')}
              onToast={showToast}
            />
          )}

          {screen === 'about' && (
            <AboutScreen
              settings={settings}
              onUpdateRating={(r) => updateSettings({ ...settings, appRating: r })}
              onBack={() => navigate('home')}
              onNavigate={navigate}
              onToast={showToast}
            />
          )}

          {screen === 'features' && (
            <FeaturesScreen onBack={() => navigate('home')} onNavigate={navigate} />
          )}

          {screen === 'surveylib' && (
            <SurveyingLibraryScreen onBack={() => navigate('engineering')} />
          )}

          {screen === 'surveyworks' && (
            <SurveyWorksScreen onBack={() => navigate('home')} />
          )}

          {screen === 'lisp' && (
            <LispLibraryScreen onBack={() => navigate('engineering')} onToast={showToast} />
          )}

          {screen === 'guide' && (
            <AppGuideScreen
              savedCount={records.length}
              gpsCount={gpsPoints.length}
              projectsCount={projects.length}
              cadCount={cadFiles.length}
              onNavigate={navigate}
              onBack={() => navigate('home')}
              onToast={showToast}
            />
          )}
        </main>

        {/* Mobile Bottom Thumb Tab Bar */}
        <nav
          className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 w-full bg-[#090806]/95 backdrop-blur-md border-t border-[#e2b859]/22 grid grid-cols-5 items-center pb-[env(safe-area-inset-bottom)]"
          aria-label="التنقل السفلي"
        >
          {mobileTabs.map((t) => {
            const active = t.id !== 'menu' && screen === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => (t.id === 'menu' ? setDrawerOpen(true) : navigate(t.id))}
                className={`flex flex-col items-center justify-center h-16 gap-1 text-[10px] font-display cursor-pointer transition-colors min-w-0 ${
                  active ? 'text-[#fae8b2] font-bold' : 'text-[#bfb191]'
                }`}
              >
                <span className={`flex items-center justify-center w-6 h-6 ${active ? 'text-[#e2b859]' : 'text-[#bfb191]'}`}>{t.icon}</span>
                <span className="truncate max-w-full px-0.5">{t.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Mobile Slide-Over Menu Drawer */}
      {drawerOpen && (
        <div className="no-print lg:hidden fixed inset-0 z-50 flex">
          <button
            type="button"
            aria-label="إغلاق القائمة"
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs cursor-pointer"
          />
          <aside className="relative z-10 w-72 max-w-[82vw] h-full bg-[#0c0a07] border-l border-[#e2b859]/30 flex flex-col">
            <div className="p-4 border-b border-[#e2b859]/20 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <PortraitAvatar size={40} rounded="xl" />
                <div>
                  <p className="font-display font-bold text-sm gold-text-gradient">العبقري العربي</p>
                  <p className="text-[11px] text-[#e2b859]">علاء AI</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-w-[40px] min-h-[40px] rounded-xl text-[#bfb191] flex items-center justify-center cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {sidebarItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-display cursor-pointer ${
                    screen === item.id
                      ? 'bg-[#e2b859]/18 text-[#fae8b2] border border-[#e2b859]/40 font-bold'
                      : 'text-[#ece1c6]'
                  }`}
                >
                  <span className="text-[#e2b859]">{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
            <div className="p-3 border-t border-[#e2b859]/20 space-y-2">
              <PWAInstallButton variant="button" onToast={showToast} />
            </div>
          </aside>
        </div>
      )}

      <OfflineIndicator />
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
