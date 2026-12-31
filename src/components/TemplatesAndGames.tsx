import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Archive,
  Copy,
  Eye,
  Gamepad2,
  Layers,
  Plus,
  Rocket,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { logAdminAction } from '../lib/firestoreService';
import {
  DEFAULT_GAMES,
  SCORING_PRESETS,
  TEMPLATE_CATEGORIES,
} from '../lib/siteDefaults';
import {
  clampStr,
  compressImageToDataUrl,
  formatDateTime,
  makeSafeId,
} from '../lib/validation';
import type {
  EsportsEvent,
  GameDoc,
  Team,
  TemplateDoc,
} from '../types';

interface Props {
  games: GameDoc[];
  events: EsportsEvent[];
  teams: Team[];
  adminEmail: string;
  onRefreshPublic: () => void;
  onUseEventTemplate?: (template: {
    title: string;
    eventType: 'tournament' | 'scrim';
    game: string;
    format: string;
    prizePool: string;
    registrationFee: string;
    totalSlots: number;
    rules: string;
    scheduleText: string;
    scoringSystem: string;
    certificateTemplateId: string;
  }) => void;
  onFlash: (msg: string, isErr?: boolean) => void;
}

type SubTab = 'games' | 'event-templates' | 'library';

const SAMPLE_PLACEHOLDERS: Record<string, string> = {
  event_name: 'NAMO Free Fire MAX Open Cup',
  game: 'Free Fire MAX',
  date: '2027-01-15',
  time: '20:00 IST',
  prize_pool: '₹10,000 Pool',
  entry_fee: 'Free / ₹99',
  slots: '48',
  team_name: 'Phantom Force',
  player_name: 'ArjunX',
  rank: '1st Place',
  points: '64',
  kills: '28',
  org_name: 'NAMO ORG',
  tagline: 'PLAY. COMPETE. DOMINATE.',
};

function renderPreview(text: string): string {
  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key) => {
    const val = SAMPLE_PLACEHOLDERS[String(key).toLowerCase()];
    return val ?? match;
  });
}

export const TemplatesAndGames: React.FC<Props> = ({
  games,
  events,
  teams,
  adminEmail,
  onRefreshPublic,
  onUseEventTemplate,
  onFlash,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('games');

  // --- Games CRUD state ---
  const [gameName, setGameName] = useState('');
  const [gameCategory, setGameCategory] = useState('Battle Royale');
  const [gameScoring, setGameScoring] = useState(SCORING_PRESETS[0].id);
  const [gameLogo, setGameLogo] = useState('');
  const [gameBanner, setGameBanner] = useState('');
  const [editingGameId, setEditingGameId] = useState('');
  const [confirmDeleteGameId, setConfirmDeleteGameId] = useState('');

  // --- Templates state ---
  const [templates, setTemplates] = useState<TemplateDoc[]>([]);
  const [confirmDeleteTplId, setConfirmDeleteTplId] = useState('');
  const [previewTpl, setPreviewTpl] = useState<TemplateDoc | null>(null);

  // Event Template Builder state
  const [etId, setEtId] = useState('');
  const [etName, setEtName] = useState('');
  const [etType, setEtType] = useState<'tournament' | 'scrim'>('tournament');
  const [etGame, setEtGame] = useState('Free Fire MAX');
  const [etFormat, setEtFormat] = useState('4v4 Squad');
  const [etPrize, setEtPrize] = useState('₹5,000 Pool');
  const [etFee, setEtFee] = useState('Free');
  const [etSlots, setEtSlots] = useState(24);
  const [etOpenNote, setEtOpenNote] = useState('Opens 7 days before event');
  const [etCloseNote, setEtCloseNote] = useState('Closes 1 hour before match');
  const [etSchedule, setEtSchedule] = useState('Lobby: 19:45 IST · Match 1: 20:00 IST · Match 2: 20:30 IST');
  const [etRules, setEtRules] = useState('Standard squad rules. No emulators, hacks, or teaming.');
  const [etScoring, setEtScoring] = useState(SCORING_PRESETS[0].label);
  const [etCertTpl, setEtCertTpl] = useState('');

  // General Template Library state
  const [tplFilterCat, setTplFilterCat] = useState<string>('All');
  const [tplId, setTplId] = useState('');
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState<string>(TEMPLATE_CATEGORIES[0]);
  const [tplGame, setTplGame] = useState('All Games');
  const [tplStatus, setTplStatus] = useState<TemplateDoc['status']>('draft');
  const [tplContent, setTplContent] = useState(
    '{{org_name}} — {{tagline}}\n\nEvent: {{event_name}} ({{game}})\nDate: {{date}} · {{time}}\nPrize: {{prize_pool}} | Entry: {{entry_fee}} | Slots: {{slots}}'
  );

  const loadTemplates = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'templates'), limit(120)));
      setTemplates(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TemplateDoc, 'id'>) }))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      );
    } catch (err) {
      console.warn('Templates load warning:', err);
    }
  };

  useEffect(() => {
    void loadTemplates();
  }, []);

  const gameLinkedCounts = useMemo(() => {
    const map: Record<string, { events: number; teams: number }> = {};
    for (const g of games) {
      const norm = g.name.toLowerCase();
      map[g.id] = {
        events: events.filter((e) => e.game.toLowerCase() === norm).length,
        teams: teams.filter((t) => t.game.toLowerCase() === norm).length,
      };
    }
    return map;
  }, [games, events, teams]);

  const handleSeedDefaultGames = async () => {
    const now = new Date().toISOString();
    try {
      for (const g of DEFAULT_GAMES) {
        await setDoc(doc(db, 'games', g.id), {
          name: g.name,
          slug: g.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          category: g.category,
          scoringPreset: g.scoringPreset,
          active: g.active,
          createdAt: now,
          updatedAt: now,
        });
      }
      await logAdminAction({
        action: 'Seed Default Games',
        module: 'Games',
        details: `Initialized ${DEFAULT_GAMES.length} supported games.`,
        adminEmail,
      });
      onFlash('Default games initialized in database.');
      onRefreshPublic();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'games/batch');
    }
  };

  const handleUploadImg = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (v: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 420, 110000);
      setter(dataUrl);
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Image upload failed.', true);
    }
  };

  const handleSaveGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gameName.trim()) return;
    const id = editingGameId || makeSafeId('game');
    const now = new Date().toISOString();
    try {
      const existing = games.find((g) => g.id === id);
      await setDoc(doc(db, 'games', id), {
        name: clampStr(gameName, 60),
        slug: clampStr(gameName.toLowerCase().replace(/[^a-z0-9]+/g, '-'), 60),
        category: clampStr(gameCategory, 40),
        scoringPreset: clampStr(gameScoring, 80),
        ...(gameLogo ? { logoUrl: gameLogo } : {}),
        ...(gameBanner ? { bannerUrl: gameBanner } : {}),
        active: existing ? existing.active : true,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      });
      await logAdminAction({
        action: editingGameId ? 'Update Game' : 'Add Game',
        module: 'Games',
        targetId: id,
        targetLabel: gameName,
        details: `Saved game "${gameName}" (${gameCategory}).`,
        adminEmail,
      });
      setEditingGameId('');
      setGameName('');
      setGameLogo('');
      setGameBanner('');
      onFlash(`Saved game "${gameName}".`);
      onRefreshPublic();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `games/${id}`);
    }
  };

  const handleToggleGame = async (g: GameDoc) => {
    try {
      await updateDoc(doc(db, 'games', g.id), {
        active: !g.active,
        updatedAt: new Date().toISOString(),
      });
      onFlash(`${g.name} marked ${!g.active ? 'active' : 'inactive'}.`);
      onRefreshPublic();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `games/${g.id}`);
    }
  };

  const handleDeleteGame = async (g: GameDoc) => {
    const linked = gameLinkedCounts[g.id];
    if (linked && (linked.events > 0 || linked.teams > 0)) {
      onFlash(
        `Cannot delete "${g.name}" because ${linked.events} event(s) and ${linked.teams} team(s) are linked. Deactivate it instead.`,
        true
      );
      setConfirmDeleteGameId('');
      return;
    }
    try {
      await deleteDoc(doc(db, 'games', g.id));
      await logAdminAction({
        action: 'Delete Game',
        module: 'Games',
        targetId: g.id,
        targetLabel: g.name,
        details: `Safely deleted unlinked game "${g.name}".`,
        adminEmail,
      });
      setConfirmDeleteGameId('');
      onFlash(`Deleted "${g.name}".`);
      onRefreshPublic();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `games/${g.id}`);
    }
  };

  const handleSaveEventTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!etName.trim()) return;
    const id = etId || makeSafeId('evtpl');
    const now = new Date().toISOString();
    const existing = templates.find((t) => t.id === id);
    const content = `${etName}\nType: ${etType} | Game: ${etGame} | Format: ${etFormat}\nEntry Fee: ${etFee} | Prize: ${etPrize} | Slots: ${etSlots}\nOpen: ${etOpenNote} | Close: ${etCloseNote}\nScoring: ${etScoring}\nSchedule: ${etSchedule}\nRules: ${etRules}`;
    try {
      await setDoc(doc(db, 'templates', id), {
        name: clampStr(etName, 120),
        category: etType === 'scrim' ? 'Scrim Templates' : 'Tournament Templates',
        game: clampStr(etGame, 60),
        status: 'published',
        content: clampStr(content, 6000),
        metadata: {
          isEventTemplate: true,
          eventType: etType,
          format: clampStr(etFormat, 60),
          prizePool: clampStr(etPrize, 60),
          registrationFee: clampStr(etFee, 40),
          totalSlots: Math.max(1, Number(etSlots) || 12),
          openNote: clampStr(etOpenNote, 120),
          closeNote: clampStr(etCloseNote, 120),
          scheduleText: clampStr(etSchedule, 1000),
          rules: clampStr(etRules, 2000),
          scoringSystem: clampStr(etScoring, 80),
          certificateTemplateId: clampStr(etCertTpl, 128),
        },
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      });
      await logAdminAction({
        action: etId ? 'Update Event Template' : 'Create Event Template',
        module: 'Templates',
        targetId: id,
        targetLabel: etName,
        details: `Saved reusable ${etType} template for ${etGame}.`,
        adminEmail,
      });
      setEtId('');
      setEtName('');
      onFlash(`Saved event template "${etName}".`);
      await loadTemplates();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `templates/${id}`);
    }
  };

  const handleSaveLibraryTpl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !tplContent.trim()) return;
    const id = tplId || makeSafeId('tpl');
    const now = new Date().toISOString();
    const existing = templates.find((t) => t.id === id);
    try {
      await setDoc(doc(db, 'templates', id), {
        name: clampStr(tplName, 120),
        category: clampStr(tplCategory, 60),
        game: clampStr(tplGame, 60),
        status: tplStatus,
        content: clampStr(tplContent, 6000),
        ...(existing?.metadata ? { metadata: existing.metadata } : {}),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      });
      await logAdminAction({
        action: tplId ? 'Update Template' : 'Create Template',
        module: 'Templates',
        targetId: id,
        targetLabel: tplName,
        details: `Saved "${tplName}" in ${tplCategory} (${tplStatus}).`,
        adminEmail,
      });
      setTplId('');
      setTplName('');
      onFlash(`Saved template "${tplName}".`);
      await loadTemplates();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `templates/${id}`);
    }
  };

  const handleDuplicateTemplate = async (t: TemplateDoc) => {
    const id = makeSafeId('tpl');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'templates', id), {
        name: clampStr(`${t.name} (Copy)`, 120),
        category: t.category,
        ...(t.game ? { game: t.game } : {}),
        status: 'draft',
        content: t.content,
        ...(t.metadata ? { metadata: t.metadata } : {}),
        createdAt: now,
        updatedAt: now,
      });
      onFlash(`Duplicated "${t.name}".`);
      await loadTemplates();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `templates/${id}`);
    }
  };

  const handleTplStatus = async (t: TemplateDoc, status: TemplateDoc['status']) => {
    try {
      await updateDoc(doc(db, 'templates', t.id), {
        status,
        updatedAt: new Date().toISOString(),
      });
      onFlash(`"${t.name}" set to ${status}.`);
      await loadTemplates();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `templates/${t.id}`);
    }
  };

  const handleDeleteTemplate = async (t: TemplateDoc) => {
    try {
      await deleteDoc(doc(db, 'templates', t.id));
      setConfirmDeleteTplId('');
      onFlash(`Deleted template "${t.name}".`);
      await loadTemplates();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `templates/${t.id}`);
    }
  };

  const eventTemplates = templates.filter(
    (t) =>
      t.metadata?.isEventTemplate === true ||
      t.category === 'Tournament Templates' ||
      t.category === 'Scrim Templates'
  );

  const filteredLibrary =
    tplFilterCat === 'All'
      ? templates
      : templates.filter((t) => t.category === tplFilterCat);

  const gameOptions =
    games.length > 0
      ? games.map((g) => g.name)
      : DEFAULT_GAMES.map((g) => g.name);

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Games & Template Management</h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Manage supported games, reusable event templates, and all 10 template categories with live placeholders.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 rounded-lg border border-white/10 bg-[#09090d] p-1">
          {[
            { id: 'games' as const, label: 'All Games', icon: <Gamepad2 className="w-3.5 h-3.5" /> },
            { id: 'event-templates' as const, label: 'Event Templates', icon: <Rocket className="w-3.5 h-3.5" /> },
            { id: 'library' as const, label: 'Template Library (10)', icon: <Layers className="w-3.5 h-3.5" /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                subTab === item.id ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* ---------- ALL GAMES MANAGEMENT ---------- */}
      {subTab === 'games' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveGame} className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-white">
                {editingGameId ? 'Edit Game' : 'Add New Supported Game'}
              </h3>
              {games.length === 0 && (
                <button
                  type="button"
                  onClick={handleSeedDefaultGames}
                  className="rounded-lg border border-purple-500/40 bg-purple-600/20 px-3 py-1.5 text-xs font-medium text-purple-200 hover:bg-purple-600/30 cursor-pointer"
                >
                  Load Default Games (FF MAX, BGMI, CODM, Valorant)
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                required
                value={gameName}
                onChange={(e) => setGameName(e.target.value)}
                placeholder="Game Name (e.g., Free Fire MAX) *"
                className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              />
              <select
                value={gameCategory}
                onChange={(e) => setGameCategory(e.target.value)}
                className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              >
                <option value="Battle Royale">Battle Royale</option>
                <option value="Tactical FPS">Tactical FPS</option>
                <option value="Battle Royale / MP">Battle Royale / MP</option>
                <option value="MOBA">MOBA</option>
                <option value="Sports / Racing">Sports / Racing</option>
                <option value="Custom">Custom</option>
              </select>
              <select
                value={gameScoring}
                onChange={(e) => setGameScoring(e.target.value)}
                className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              >
                {SCORING_PRESETS.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-zinc-200 hover:bg-white/10 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {gameLogo ? 'Logo Ready' : 'Upload Logo'}
                <input type="file" accept="image/*" onChange={(e) => void handleUploadImg(e, setGameLogo)} className="hidden" />
              </label>
              <label className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-zinc-200 hover:bg-white/10 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {gameBanner ? 'Banner Ready' : 'Upload Banner'}
                <input type="file" accept="image/*" onChange={(e) => void handleUploadImg(e, setGameBanner)} className="hidden" />
              </label>
              <div className="ml-auto flex gap-2">
                {editingGameId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingGameId('');
                      setGameName('');
                      setGameLogo('');
                      setGameBanner('');
                    }}
                    className="rounded-lg border border-white/15 px-3 py-2 text-zinc-300 hover:text-white cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 font-semibold text-white hover:bg-purple-500 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {editingGameId ? 'Update Game' : 'Add Game'}
                </button>
              </div>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {games.map((g) => {
              const linked = gameLinkedCounts[g.id] || { events: 0, teams: 0 };
              return (
                <div key={g.id} className="rounded-xl border border-white/10 bg-[#100f17] p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {g.logoUrl ? (
                        <img src={g.logoUrl} alt={g.name} className="h-11 w-11 rounded-lg object-cover border border-white/15 shrink-0" />
                      ) : (
                        <div className="h-11 w-11 rounded-lg bg-purple-600/20 border border-purple-500/30 flex items-center justify-center shrink-0">
                          <Gamepad2 className="w-5 h-5 text-purple-300" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{g.name}</div>
                        <div className="text-[11px] text-zinc-400">
                          {g.category} · {linked.events} events · {linked.teams} teams
                        </div>
                      </div>
                    </div>
                    <span className={`text-[11px] font-medium ${g.active ? 'text-emerald-400' : 'text-zinc-500'}`}>
                      {g.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingGameId(g.id);
                        setGameName(g.name);
                        setGameCategory(g.category);
                        setGameScoring(g.scoringPreset || SCORING_PRESETS[0].id);
                        setGameLogo(g.logoUrl || '');
                        setGameBanner(g.bannerUrl || '');
                      }}
                      className="rounded border border-white/10 px-2.5 py-1 text-zinc-200 hover:bg-white/5 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleGame(g)}
                      className="rounded border border-white/10 px-2.5 py-1 text-purple-300 hover:bg-white/5 cursor-pointer"
                    >
                      {g.active ? 'Deactivate' : 'Activate'}
                    </button>
                    {confirmDeleteGameId === g.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDeleteGame(g)}
                          className="rounded bg-red-600 px-2.5 py-1 font-medium text-white cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGameId('')}
                          className="rounded bg-white/10 px-2 py-1 text-zinc-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteGameId(g.id)}
                        className="rounded border border-red-500/30 px-2.5 py-1 text-red-400 hover:bg-red-500/10 cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {games.length === 0 && (
              <div className="md:col-span-2 rounded-xl border border-white/10 bg-[#100f17] p-8 text-center text-xs text-zinc-400">
                No custom games stored yet. Click "Load Default Games" above or add your first game.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------- EVENT MANAGEMENT TEMPLATE MODE ---------- */}
      {subTab === 'event-templates' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveEventTemplate} className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4">
            <h3 className="text-base font-semibold text-white">
              {etId ? 'Edit Event Template' : 'Create Reusable Event Template'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                required
                value={etName}
                onChange={(e) => setEtName(e.target.value)}
                placeholder="Template Name (e.g., FF MAX Daily Scrims) *"
                className="md:col-span-2 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              />
              <select
                value={etType}
                onChange={(e) => setEtType(e.target.value as 'tournament' | 'scrim')}
                className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              >
                <option value="tournament">Tournament Template</option>
                <option value="scrim">Daily Scrim Template</option>
              </select>
              <select
                value={etGame}
                onChange={(e) => setEtGame(e.target.value)}
                className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              >
                {gameOptions.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
              <input value={etFormat} onChange={(e) => setEtFormat(e.target.value)} placeholder="Format (4v4 Squad)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
              <input value={etPrize} onChange={(e) => setEtPrize(e.target.value)} placeholder="Prize Pool / Points" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
              <input value={etFee} onChange={(e) => setEtFee(e.target.value)} placeholder="Registration Fee (Free / ₹99)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
              <input type="number" min={1} max={500} value={etSlots} onChange={(e) => setEtSlots(Number(e.target.value))} placeholder="Total Slots" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
              <select value={etScoring} onChange={(e) => setEtScoring(e.target.value)} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white">
                {SCORING_PRESETS.map((p) => (
                  <option key={p.id} value={p.label}>{p.label}</option>
                ))}
              </select>
              <input value={etOpenNote} onChange={(e) => setEtOpenNote(e.target.value)} placeholder="Registration Open Rule" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
              <input value={etCloseNote} onChange={(e) => setEtCloseNote(e.target.value)} placeholder="Registration Close Rule" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
              <input value={etCertTpl} onChange={(e) => setEtCertTpl(e.target.value)} placeholder="Certificate Design ID (optional)" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            </div>
            <input value={etSchedule} onChange={(e) => setEtSchedule(e.target.value)} placeholder="Match Schedule Summary" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
            <textarea rows={2} value={etRules} onChange={(e) => setEtRules(e.target.value)} placeholder="Default Tournament Rules" className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />

            <div className="flex justify-end gap-2">
              {etId && (
                <button type="button" onClick={() => { setEtId(''); setEtName(''); }} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-zinc-300 cursor-pointer">
                  Cancel
                </button>
              )}
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
                Save Event Template
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {eventTemplates.map((t) => {
              const m = t.metadata || {};
              return (
                <div key={t.id} className="rounded-xl border border-white/10 bg-[#100f17] p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-semibold text-white">{t.name}</div>
                    <div className="text-xs text-zinc-400 mt-0.5">
                      {t.game || 'Any Game'} · {String(m.format || 'Squad')} · Fee: {String(m.registrationFee || 'Free')} · Slots: {String(m.totalSlots || 12)} · {String(m.prizePool || '—')}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {onUseEventTemplate && (
                      <button
                        type="button"
                        onClick={() =>
                          onUseEventTemplate({
                            title: t.name,
                            eventType: m.eventType === 'scrim' ? 'scrim' : 'tournament',
                            game: t.game || 'Free Fire MAX',
                            format: String(m.format || '4v4 Squad'),
                            prizePool: String(m.prizePool || '₹5,000 Pool'),
                            registrationFee: String(m.registrationFee || 'Free'),
                            totalSlots: Number(m.totalSlots || 24),
                            rules: String(m.rules || ''),
                            scheduleText: String(m.scheduleText || ''),
                            scoringSystem: String(m.scoringSystem || SCORING_PRESETS[0].label),
                            certificateTemplateId: String(m.certificateTemplateId || ''),
                          })
                        }
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                      >
                        Use Template
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDuplicateTemplate(t)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-zinc-300 hover:text-white cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTemplate(t)}
                      className="rounded-lg border border-red-500/30 px-2.5 py-1.5 text-red-400 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
            {eventTemplates.length === 0 && (
              <div className="rounded-xl border border-white/10 bg-[#100f17] p-8 text-center text-xs text-zinc-400">
                No event templates created yet. Save unlimited reusable formats above.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------- 10-CATEGORY TEMPLATE LIBRARY ---------- */}
      {subTab === 'library' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveLibraryTpl} className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4">
            <h3 className="text-base font-semibold text-white">
              {tplId ? 'Edit Library Template' : 'Create Template (With {{placeholders}})'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input
                required
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="Template Name *"
                className="md:col-span-2 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              />
              <select
                value={tplCategory}
                onChange={(e) => setTplCategory(e.target.value)}
                className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              >
                {TEMPLATE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={tplStatus}
                onChange={(e) => setTplStatus(e.target.value as TemplateDoc['status'])}
                className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                value={tplGame}
                onChange={(e) => setTplGame(e.target.value)}
                className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              >
                <option value="All Games">All Games</option>
                {gameOptions.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
              <div className="md:col-span-2 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                <span>Placeholders:</span>
                {['event_name', 'game', 'team_name', 'player_name', 'rank', 'points', 'prize_pool', 'tagline'].map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => setTplContent((prev) => `${prev} {{${ph}}}`)}
                    className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-purple-300 hover:bg-white/10 cursor-pointer"
                  >
                    {`{{${ph}}}`}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              required
              rows={5}
              value={tplContent}
              onChange={(e) => setTplContent(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs font-mono text-white"
            />
            <div className="flex justify-end gap-2">
              {tplId && (
                <button type="button" onClick={() => { setTplId(''); setTplName(''); }} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-zinc-300 cursor-pointer">
                  Cancel
                </button>
              )}
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">
                <Save className="w-3.5 h-3.5" />
                Save Template
              </button>
            </div>
          </form>

          {/* Filter & Library List */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={tplFilterCat}
              onChange={(e) => setTplFilterCat(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
            >
              <option value="All">All 10 Categories ({templates.length})</option>
              {TEMPLATE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c} ({templates.filter((t) => t.category === c).length})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-3">
            {filteredLibrary.map((t) => (
              <div key={t.id} className="rounded-xl border border-white/10 bg-[#100f17] p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-white">{t.name}</div>
                    <div className="text-[11px] text-zinc-400">
                      {t.category} · {t.game || 'All Games'} · Status:{' '}
                      <span className={t.status === 'published' ? 'text-emerald-400' : t.status === 'archived' ? 'text-zinc-500' : 'text-amber-300'}>
                        {t.status}
                      </span>{' '}
                      · Updated {formatDateTime(t.updatedAt)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <button type="button" onClick={() => setPreviewTpl(t)} className="inline-flex items-center gap-1 rounded border border-white/10 px-2 py-1 text-zinc-200 hover:bg-white/5 cursor-pointer">
                      <Eye className="w-3 h-3" /> Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTplId(t.id);
                        setTplName(t.name);
                        setTplCategory(t.category);
                        setTplGame(t.game || 'All Games');
                        setTplStatus(t.status);
                        setTplContent(t.content);
                      }}
                      className="rounded border border-white/10 px-2 py-1 text-zinc-200 hover:bg-white/5 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button type="button" onClick={() => handleDuplicateTemplate(t)} className="rounded border border-white/10 px-2 py-1 text-zinc-200 hover:bg-white/5 cursor-pointer">
                      Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTplStatus(t, t.status === 'published' ? 'draft' : 'published')}
                      className="rounded border border-purple-500/30 px-2 py-1 text-purple-300 hover:bg-purple-500/10 cursor-pointer"
                    >
                      {t.status === 'published' ? 'Unpublish' : 'Publish'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTplStatus(t, 'archived')}
                      className="inline-flex items-center gap-1 rounded border border-white/10 px-2 py-1 text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <Archive className="w-3 h-3" /> Archive
                    </button>
                    {confirmDeleteTplId === t.id ? (
                      <>
                        <button type="button" onClick={() => handleDeleteTemplate(t)} className="rounded bg-red-600 px-2 py-1 text-white cursor-pointer">Confirm</button>
                        <button type="button" onClick={() => setConfirmDeleteTplId('')} className="rounded bg-white/10 px-2 py-1 text-zinc-300 cursor-pointer">Cancel</button>
                      </>
                    ) : (
                      <button type="button" onClick={() => setConfirmDeleteTplId(t.id)} className="rounded border border-red-500/30 px-2 py-1 text-red-400 hover:bg-red-500/10 cursor-pointer">
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {filteredLibrary.length === 0 && (
              <div className="rounded-xl border border-white/10 bg-[#100f17] p-8 text-center text-xs text-zinc-400">
                No templates in this category yet.
              </div>
            )}
          </div>

          {previewTpl && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
              <div className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#111019] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-purple-300">{previewTpl.category}</div>
                    <h4 className="text-lg font-bold text-white">{previewTpl.name}</h4>
                  </div>
                  <button type="button" onClick={() => setPreviewTpl(null)} className="rounded-lg border border-white/15 px-3 py-1 text-xs text-zinc-300 hover:text-white cursor-pointer">
                    Close
                  </button>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#09090d] p-4 text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">
                  {renderPreview(previewTpl.content)}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
