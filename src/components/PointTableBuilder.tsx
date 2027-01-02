import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
} from 'firebase/firestore';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { logAdminAction } from '../lib/firestoreService';
import { SCORING_PRESETS } from '../lib/siteDefaults';
import { clampStr, compressImageToDataUrl, makeSafeId } from '../lib/validation';
import type {
  EsportsEvent,
  GameDoc,
  PointTableColumn,
  PointTableDoc,
  PointTableRow,
} from '../types';

interface Props {
  events: EsportsEvent[];
  games: GameDoc[];
  adminEmail: string;
  onFlash: (msg: string, isErr?: boolean) => void;
  initialEventId?: string;
}

const DEFAULT_COLUMNS: PointTableColumn[] = [
  { id: 'match_00', label: 'Match 00', type: 'match' },
  { id: 'placement', label: 'Placement Pts', type: 'placement' },
  { id: 'kills', label: 'Kill Pts', type: 'kills' },
  { id: 'total', label: 'Total Pts', type: 'total' },
];

/**
 * Safely parse numeric text (including "00", "0", "05.5") into a JS number
 * ONLY for calculations & ranking — never mutates the user's raw input string.
 */
function parseNumericForCalc(raw: number | string | undefined): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (!raw) return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : 0;
}

function formatTotalDisplay(num: number): string {
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

export const PointTableBuilder: React.FC<Props> = ({
  events,
  games,
  adminEmail,
  onFlash,
  initialEventId,
}) => {
  const [tables, setTables] = useState<PointTableDoc[]>([]);
  const [editingId, setEditingId] = useState<string>('');
  const [title, setTitle] = useState('New Point Table');
  const [eventId, setEventId] = useState(initialEventId || '');
  const [game, setGame] = useState('Free Fire MAX');
  const [scope, setScope] = useState<'daily' | 'weekly' | 'overall'>('overall');
  const [scoringRule, setScoringRule] = useState(SCORING_PRESETS[0].label);
  const [columns, setColumns] = useState<PointTableColumn[]>(DEFAULT_COLUMNS);
  const [rows, setRows] = useState<PointTableRow[]>([
    {
      id: 'row_1',
      teamName: 'Team 1',
      values: { match_00: '00', placement: '0', kills: '0', total: '0' },
    },
  ]);
  const [published, setPublished] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColType, setNewColType] = useState<'match' | 'custom'>('match');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string>('');
  const sheetRef = useRef<HTMLDivElement>(null);

  const loadTables = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'pointTables'), limit(60)));
      setTables(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PointTableDoc, 'id'>) })));
    } catch (err) {
      console.warn('Load point tables error:', err);
    }
  };

  useEffect(() => {
    void loadTables();
  }, []);

  useEffect(() => {
    if (initialEventId) {
      setEventId(initialEventId);
      const ev = events.find((e) => e.id === initialEventId);
      if (ev && !editingId) {
        setTitle(`${ev.title} Point Table`);
        setGame(ev.game);
      }
    }
  }, [initialEventId, events, editingId]);

  const loadTemplateIntoEditor = (t: PointTableDoc) => {
    setEditingId(t.id);
    setTitle(t.title);
    setEventId(t.eventId || '');
    setGame(t.game);
    setScope(t.standingScope);
    setScoringRule(t.scoringRuleName);
    setColumns(t.columns);
    // Preserve raw values as strings so leading zeros are never stripped on load
    setRows(
      t.rows.map((r) => {
        const strValues: Record<string, string> = {};
        Object.entries(r.values || {}).forEach(([k, v]) => {
          strValues[k] = v === undefined || v === null ? '' : String(v);
        });
        return { ...r, values: strValues };
      })
    );
    setPublished(t.published);
  };

  const resetNew = () => {
    setEditingId('');
    setTitle('New Point Table');
    setEventId(initialEventId || '');
    setScope('overall');
    setScoringRule(SCORING_PRESETS[0].label);
    setColumns(DEFAULT_COLUMNS);
    setRows([
      {
        id: makeSafeId('row'),
        teamName: 'Team 1',
        values: { match_00: '00', placement: '0', kills: '0', total: '0' },
      },
    ]);
    setPublished(false);
    setConfirmReset(false);
  };

  const recalcRowTotal = (row: PointTableRow, cols: PointTableColumn[]): number => {
    let sum = 0;
    cols.forEach((c) => {
      if (c.type !== 'total') {
        sum += parseNumericForCalc(row.values[c.id]);
      }
    });
    return sum;
  };

  /**
   * Preserves raw string input (including leading zeros like "00", "05", and decimals like "12.5")
   * while computing the numeric total separately.
   */
  const updateCell = (rowId: string, colId: string, rawValue: string, isTotalCol = false) => {
    // Allow digits, optional single decimal point, and empty string; preserve leading zeros
    const sanitized = rawValue.replace(/[^0-9.-]/g, '');
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        const nextValues: Record<string, number | string> = {
          ...r.values,
          [colId]: sanitized,
        };
        if (!isTotalCol) {
          const totalCol = columns.find((c) => c.type === 'total');
          if (totalCol) {
            const sum = recalcRowTotal({ ...r, values: nextValues }, columns);
            nextValues[totalCol.id] = formatTotalDisplay(sum);
          }
        }
        return { ...r, values: nextValues };
      })
    );
  };

  const addColumn = (presetLabel?: string, presetType?: 'match' | 'custom') => {
    const type = presetType || newColType;
    const label =
      presetLabel ||
      newColName.trim() ||
      `Match ${String(columns.filter((c) => c.type === 'match').length).padStart(2, '0')}`;
    const colId = makeSafeId(type === 'match' ? 'match' : 'col');
    setColumns((prev) => {
      const totalIdx = prev.findIndex((c) => c.type === 'total');
      const next = [...prev];
      const item: PointTableColumn = { id: colId, label: clampStr(label, 24), type };
      if (totalIdx >= 0) next.splice(totalIdx, 0, item);
      else next.push(item);
      return next;
    });
    setRows((prev) =>
      prev.map((r) => ({ ...r, values: { ...r.values, [colId]: '0' } }))
    );
    if (!presetLabel) setNewColName('');
  };

  const moveColumn = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= columns.length) return;
    setColumns((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const removeColumn = (id: string) => {
    if (columns.length <= 1) return;
    setColumns((prev) => prev.filter((c) => c.id !== id));
  };

  const addRow = () => {
    const values: Record<string, string> = {};
    columns.forEach((c) => (values[c.id] = c.label.includes('00') ? '00' : '0'));
    setRows((prev) => [...prev, { id: makeSafeId('row'), teamName: `Team ${prev.length + 1}`, values }]);
  };

  const uploadTeamLogo = async (rowId: string, file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 128, 30000);
      setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, teamLogoUrl: dataUrl } : r)));
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Logo upload failed.', true);
    }
  };

  const handleSave = async (pubOverride?: boolean) => {
    const targetPub = pubOverride !== undefined ? pubOverride : published;
    const id = editingId || makeSafeId('pt');
    const now = new Date().toISOString();
    const linkedEvent = events.find((e) => e.id === eventId);
    const payload = {
      title: clampStr(title || 'Point Table', 120),
      eventId: eventId || '',
      eventTitle: linkedEvent?.title || '',
      game: clampStr(game, 60),
      standingScope: scope,
      scoringRuleName: clampStr(scoringRule, 80),
      columns,
      rows,
      published: targetPub,
      createdAt: tables.find((t) => t.id === id)?.createdAt || now,
      updatedAt: now,
    };
    try {
      await setDoc(doc(db, 'pointTables', id), payload);
      setEditingId(id);
      setPublished(targetPub);
      await logAdminAction({
        action: targetPub ? 'Publish Point Table' : 'Save Point Table',
        module: 'Point Tables',
        targetId: id,
        targetLabel: payload.title,
        details: `${rows.length} teams · ${columns.length} columns · ${scope} standings.`,
        adminEmail,
      });
      onFlash(`Point table "${payload.title}" ${targetPub ? 'published live' : 'saved as draft'}.`);
      await loadTables();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `pointTables/${id}`);
    }
  };

  const handleDuplicate = async (t: PointTableDoc) => {
    const newId = makeSafeId('pt');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'pointTables', newId), {
        ...t,
        title: clampStr(`${t.title} Copy`, 120),
        published: false,
        createdAt: now,
        updatedAt: now,
      });
      onFlash(`Duplicated "${t.title}".`);
      await loadTables();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `pointTables/${newId}`);
    }
  };

  const handleResetScores = () => {
    setRows((prev) =>
      prev.map((r) => {
        const next: Record<string, string> = {};
        columns.forEach((c) => (next[c.id] = '0'));
        return { ...r, values: next };
      })
    );
    setConfirmReset(false);
    onFlash('All scores reset to 0 for the new tournament.');
  };

  const handleDeleteTable = async (t: PointTableDoc) => {
    try {
      await deleteDoc(doc(db, 'pointTables', t.id));
      if (editingId === t.id) resetNew();
      setConfirmDeleteId('');
      await loadTables();
      onFlash(`Deleted "${t.title}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `pointTables/${t.id}`);
    }
  };

  const exportPNG = async () => {
    if (!sheetRef.current) return;
    const canvas = await html2canvas(sheetRef.current, { backgroundColor: '#09090d', scale: 2 });
    const link = document.createElement('a');
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const exportPDF = async () => {
    if (!sheetRef.current) return;
    const canvas = await html2canvas(sheetRef.current, { backgroundColor: '#09090d', scale: 2 });
    const img = canvas.toDataURL('image/png');
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const width = pdf.internal.pageSize.getWidth() - 40;
    const height = (canvas.height * width) / canvas.width;
    pdf.addImage(img, 'PNG', 20, 20, width, Math.min(height, pdf.internal.pageSize.getHeight() - 40));
    pdf.save(`${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
  };

  const exportExcel = () => {
    const data = sortedRows.map((r, i) => {
      const obj: Record<string, string | number> = { 'Overall Rank': i + 1, Team: r.teamName };
      columns.forEach((c) => {
        obj[c.label] = String(r.values[c.id] ?? '0');
      });
      return obj;
    });
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, scope.toUpperCase());
    XLSX.writeFile(wb, `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.xlsx`);
  };

  const sortedRows = [...rows].sort((a, b) => {
    const totalCol = columns.find((c) => c.type === 'total');
    if (!totalCol) return 0;
    return parseNumericForCalc(b.values[totalCol.id]) - parseNumericForCalc(a.values[totalCol.id]);
  });

  const gameOptions =
    games.length > 0 ? games.map((g) => g.name) : ['Free Fire MAX', 'BGMI', 'COD Mobile', 'Valorant'];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Dynamic Point Table Builder</h2>
          <p className="text-xs text-zinc-400">
            Supports Match 0, Match 00, Match 1+, leading zeros (e.g. 00, 05), and decimal scores without auto-stripping.
          </p>
        </div>
        <button
          type="button"
          onClick={resetNew}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-white hover:bg-white/10 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New Table
        </button>
      </div>

      {/* Saved Templates List */}
      {tables.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {tables.map((t) => (
            <div
              key={t.id}
              className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${
                editingId === t.id
                  ? 'border-purple-500 bg-purple-600/20 text-white'
                  : 'border-white/10 bg-[#100f17] text-zinc-300'
              }`}
            >
              <button
                type="button"
                onClick={() => loadTemplateIntoEditor(t)}
                className="font-medium hover:text-white cursor-pointer"
              >
                {t.title} ({t.standingScope}) {t.published ? '· Live' : '· Draft'}
              </button>
              <button
                type="button"
                onClick={() => handleDuplicate(t)}
                title="Duplicate"
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <Copy className="w-3 h-3" />
              </button>
              {confirmDeleteId === t.id ? (
                <span className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleDeleteTable(t)}
                    className="text-red-400 font-semibold hover:text-red-300 cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId('')}
                    className="text-zinc-400 hover:text-white cursor-pointer"
                  >
                    No
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(t.id)}
                  title="Delete"
                  className="text-zinc-400 hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Meta Config with explicit labels */}
      <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="lg:col-span-2">
          <label className="block text-[11px] font-medium text-zinc-400 mb-1">Table Title</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Point Table Title"
            className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-zinc-400 mb-1">Linked Event / Round</label>
          <select
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
          >
            <option value="">Standalone Template</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title} {ev.roundLabel ? `(${ev.roundLabel})` : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-zinc-400 mb-1">Game</label>
          <select
            value={game}
            onChange={(e) => setGame(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
          >
            {gameOptions.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-zinc-400 mb-1">Standing Scope</label>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as 'daily' | 'weekly' | 'overall')}
            className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
          >
            <option value="daily">Daily Standings</option>
            <option value="weekly">Weekly Standings</option>
            <option value="overall">Overall Standings</option>
          </select>
        </div>
        <div className="md:col-span-2 lg:col-span-2">
          <label className="block text-[11px] font-medium text-zinc-400 mb-1">Scoring Rule System</label>
          <select
            value={scoringRule}
            onChange={(e) => setScoringRule(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white"
          >
            {SCORING_PRESETS.map((s) => (
              <option key={s.id} value={s.label}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-1 lg:col-span-3">
          <label className="block text-[11px] font-medium text-zinc-400 mb-1">
            Add Match / Custom Column
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="e.g. Match 02 or Bonus"
              className="flex-1 min-w-[140px] rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-2 text-xs text-white"
            />
            <select
              value={newColType}
              onChange={(e) => setNewColType(e.target.value as 'match' | 'custom')}
              className="rounded-lg border border-white/10 bg-[#09090d] px-2 py-2 text-xs text-white"
            >
              <option value="match">Match</option>
              <option value="custom">Custom</option>
            </select>
            <button
              type="button"
              onClick={() => addColumn()}
              className="rounded-lg bg-white/10 px-3 py-2 text-xs text-white hover:bg-white/20 cursor-pointer"
            >
              + Column
            </button>
            <button
              type="button"
              onClick={() => addColumn('Match 0', 'match')}
              className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-2.5 py-2 text-xs text-purple-200 hover:bg-purple-500/20 cursor-pointer"
            >
              + Match 0
            </button>
            <button
              type="button"
              onClick={() => addColumn('Match 00', 'match')}
              className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-2.5 py-2 text-xs text-purple-200 hover:bg-purple-500/20 cursor-pointer"
            >
              + Match 00
            </button>
            <button
              type="button"
              onClick={() =>
                addColumn(
                  `Match ${columns.filter((c) => c.type === 'match').length + 1}`,
                  'match'
                )
              }
              className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-2.5 py-2 text-xs text-purple-200 hover:bg-purple-500/20 cursor-pointer"
            >
              + Next Match
            </button>
          </div>
        </div>
      </div>

      {/* Live Exportable Sheet */}
      <div ref={sheetRef} className="overflow-x-auto rounded-xl border border-purple-500/30 bg-[#0c0a14] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h3 className="text-lg font-bold text-white">{title}</h3>
            <div className="text-xs text-purple-300">
              {game} · {scope.toUpperCase()} STANDINGS · {scoringRule}
            </div>
          </div>
          <div className="text-xs font-mono text-zinc-400">NAMO ORG</div>
        </div>

        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-white/10 text-left text-zinc-300">
              <th className="p-2 w-16">Rank</th>
              <th className="p-2 min-w-[200px]">Team Name & Logo</th>
              {columns.map((c, idx) => (
                <th key={c.id} className="p-2 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveColumn(idx, -1)}
                      className="text-zinc-500 hover:text-white cursor-pointer"
                      aria-label={`Move ${c.label} left`}
                    >
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                    <span>{c.label}</span>
                    <button
                      type="button"
                      onClick={() => moveColumn(idx, 1)}
                      className="text-zinc-500 hover:text-white cursor-pointer"
                      aria-label={`Move ${c.label} right`}
                    >
                      <ArrowRight className="w-3 h-3" />
                    </button>
                    {columns.length > 1 && c.type !== 'total' && (
                      <button
                        type="button"
                        onClick={() => removeColumn(c.id)}
                        className="text-zinc-500 hover:text-red-400 cursor-pointer"
                        aria-label={`Remove ${c.label}`}
                      >
                        ×
                      </button>
                    )}
                  </div>
                </th>
              ))}
              <th className="p-2 w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {sortedRows.map((row, rIdx) => (
              <tr key={row.id}>
                <td className="p-2 font-mono tabular-nums font-semibold text-purple-300">
                  #{rIdx + 1}
                </td>
                <td className="p-2">
                  <div className="flex items-center gap-2">
                    <label
                      className="h-8 w-8 rounded border border-white/15 bg-[#09090d] overflow-hidden flex items-center justify-center shrink-0 cursor-pointer"
                      title="Upload team logo"
                    >
                      {row.teamLogoUrl ? (
                        <img
                          src={row.teamLogoUrl}
                          alt={row.teamName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Upload className="w-3 h-3 text-zinc-500" />
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => uploadTeamLogo(row.id, e.target.files?.[0])}
                        className="hidden"
                      />
                    </label>
                    <input
                      aria-label={`Team name row ${rIdx + 1}`}
                      value={row.teamName}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((r) => (r.id === row.id ? { ...r, teamName: e.target.value } : r))
                        )
                      }
                      className="w-full bg-transparent text-white font-medium focus:outline-none focus:border-b focus:border-purple-500"
                    />
                  </div>
                </td>
                {columns.map((c) => (
                  <td key={c.id} className="p-2 text-right">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`${row.teamName} ${c.label}`}
                      value={row.values[c.id] === undefined ? '' : String(row.values[c.id])}
                      onChange={(e) => updateCell(row.id, c.id, e.target.value, c.type === 'total')}
                      placeholder="0"
                      className={`w-20 rounded border px-2 py-1.5 text-right font-mono tabular-nums focus:outline-none focus:border-purple-400 ${
                        c.type === 'total'
                          ? 'border-purple-500/40 bg-purple-600/15 font-bold text-white'
                          : 'border-white/10 bg-[#09090d] text-zinc-200'
                      }`}
                    />
                  </td>
                ))}
                <td className="p-2 text-right">
                  <button
                    type="button"
                    onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}
                    className="text-zinc-500 hover:text-red-400 cursor-pointer"
                    aria-label={`Remove ${row.teamName}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Action Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 items-center">
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-white hover:bg-white/10 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Team Row
          </button>
          {confirmReset ? (
            <div className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
              <span>Reset all scores to 0?</span>
              <button
                type="button"
                onClick={handleResetScores}
                className="font-semibold text-white hover:underline cursor-pointer"
              >
                Yes, Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="text-zinc-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-300 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Scores
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportPNG}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-white hover:bg-white/10 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> PNG
          </button>
          <button
            type="button"
            onClick={exportPDF}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-white hover:bg-white/10 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> PDF
          </button>
          <button
            type="button"
            onClick={exportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-white hover:bg-white/10 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
          <button
            type="button"
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/40 bg-purple-500/10 px-3.5 py-2 text-xs font-medium text-purple-200 hover:bg-purple-500/20 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>
          <button
            type="button"
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
          >
            {published ? 'Update Live Table' : 'Publish Live'}
          </button>
        </div>
      </div>
    </div>
  );
};
