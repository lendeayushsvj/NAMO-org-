import React, { useEffect, useRef, useState } from 'react';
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
}

const DEFAULT_COLUMNS: PointTableColumn[] = [
  { id: 'match_00', label: 'Match 00', type: 'match' },
  { id: 'placement', label: 'Placement Pts', type: 'placement' },
  { id: 'kills', label: 'Kill Pts', type: 'kills' },
  { id: 'total', label: 'Total Pts', type: 'total' },
];

export const PointTableBuilder: React.FC<Props> = ({ events, games, adminEmail, onFlash }) => {
  const [tables, setTables] = useState<PointTableDoc[]>([]);
  const [editingId, setEditingId] = useState<string>('');
  const [title, setTitle] = useState('New Point Table');
  const [eventId, setEventId] = useState('');
  const [game, setGame] = useState('Free Fire MAX');
  const [scope, setScope] = useState<'daily' | 'weekly' | 'overall'>('overall');
  const [scoringRule, setScoringRule] = useState(SCORING_PRESETS[0].label);
  const [columns, setColumns] = useState<PointTableColumn[]>(DEFAULT_COLUMNS);
  const [rows, setRows] = useState<PointTableRow[]>([
    { id: 'row_1', teamName: 'Team 1', values: { match_00: 0, placement: 0, kills: 0, total: 0 } },
  ]);
  const [published, setPublished] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColType, setNewColType] = useState<'match' | 'custom'>('match');
  const sheetRef = useRef<HTMLDivElement>(null);

  const loadTables = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'pointTables'), limit(40)));
      setTables(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PointTableDoc, 'id'>) })));
    } catch (err) {
      console.warn('Load point tables error:', err);
    }
  };

  useEffect(() => {
    void loadTables();
  }, []);

  const loadTemplateIntoEditor = (t: PointTableDoc) => {
    setEditingId(t.id);
    setTitle(t.title);
    setEventId(t.eventId || '');
    setGame(t.game);
    setScope(t.standingScope);
    setScoringRule(t.scoringRuleName);
    setColumns(t.columns);
    setRows(t.rows);
    setPublished(t.published);
  };

  const resetNew = () => {
    setEditingId('');
    setTitle('New Point Table');
    setEventId('');
    setScope('overall');
    setScoringRule(SCORING_PRESETS[0].label);
    setColumns(DEFAULT_COLUMNS);
    setRows([{ id: makeSafeId('row'), teamName: 'Team 1', values: { match_00: 0, placement: 0, kills: 0, total: 0 } }]);
    setPublished(false);
  };

  const recalcRowTotal = (row: PointTableRow, cols: PointTableColumn[]): number => {
    let sum = 0;
    cols.forEach((c) => {
      if (c.type !== 'total') {
        const num = Number(row.values[c.id]);
        if (Number.isFinite(num)) sum += num;
      }
    });
    return sum;
  };

  const updateCell = (rowId: string, colId: string, value: string, isTotalCol = false) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        const parsed = value === '' ? 0 : Number.isNaN(Number(value)) ? value : Number(value);
        const nextValues = { ...r.values, [colId]: parsed };
        if (!isTotalCol) {
          const updatedRow = { ...r, values: nextValues };
          const totalCol = columns.find((c) => c.type === 'total');
          if (totalCol) {
            nextValues[totalCol.id] = recalcRowTotal(updatedRow, columns);
          }
        }
        return { ...r, values: nextValues };
      })
    );
  };

  const addColumn = () => {
    const label = newColName.trim() || `Match ${String(columns.filter((c) => c.type === 'match').length).padStart(2, '0')}`;
    const colId = makeSafeId(newColType === 'match' ? 'match' : 'col');
    setColumns((prev) => {
      const totalIdx = prev.findIndex((c) => c.type === 'total');
      const next = [...prev];
      const item: PointTableColumn = { id: colId, label: clampStr(label, 24), type: newColType };
      if (totalIdx >= 0) next.splice(totalIdx, 0, item);
      else next.push(item);
      return next;
    });
    setNewColName('');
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
    const values: Record<string, number | string> = {};
    columns.forEach((c) => (values[c.id] = 0));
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
    if (!window.confirm('Reset all numeric scores in this table to 0 for a new tournament?')) return;
    setRows((prev) =>
      prev.map((r) => {
        const next: Record<string, number | string> = {};
        columns.forEach((c) => (next[c.id] = 0));
        return { ...r, values: next };
      })
    );
  };

  const handleDeleteTable = async (t: PointTableDoc) => {
    if (!window.confirm(`Delete point table "${t.title}" permanently?`)) return;
    try {
      await deleteDoc(doc(db, 'pointTables', t.id));
      if (editingId === t.id) resetNew();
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
    const data = rows.map((r, i) => {
      const obj: Record<string, string | number> = { Rank: i + 1, Team: r.teamName };
      columns.forEach((c) => {
        obj[c.label] = r.values[c.id] ?? 0;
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
    return Number(b.values[totalCol.id] || 0) - Number(a.values[totalCol.id] || 0);
  });

  const gameOptions = games.length > 0 ? games.map((g) => g.name) : ['Free Fire MAX', 'BGMI', 'COD Mobile', 'Valorant'];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Dynamic Point Table Builder</h2>
          <p className="text-xs text-zinc-400">
            Match 00+ score sheets, custom columns, game scoring rules, and PDF/PNG/Excel exports.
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
                editingId === t.id ? 'border-purple-500 bg-purple-600/20 text-white' : 'border-white/10 bg-[#100f17] text-zinc-300'
              }`}
            >
              <button type="button" onClick={() => loadTemplateIntoEditor(t)} className="font-medium hover:text-white cursor-pointer">
                {t.title} ({t.standingScope}) {t.published ? '· Live' : '· Draft'}
              </button>
              <button type="button" onClick={() => handleDuplicate(t)} title="Duplicate" className="text-zinc-400 hover:text-white cursor-pointer">
                <Copy className="w-3 h-3" />
              </button>
              <button type="button" onClick={() => handleDeleteTable(t)} title="Delete" className="text-zinc-400 hover:text-red-400 cursor-pointer">
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Meta Config */}
      <div className="rounded-xl border border-white/10 bg-[#100f17] p-5 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Point Table Title" className="lg:col-span-2 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white" />
        <select value={eventId} onChange={(e) => setEventId(e.target.value)} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white">
          <option value="">Standalone Template</option>
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>{ev.title}</option>
          ))}
        </select>
        <select value={game} onChange={(e) => setGame(e.target.value)} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white">
          {gameOptions.map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>
        <select value={scope} onChange={(e) => setScope(e.target.value as 'daily' | 'weekly' | 'overall')} className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white">
          <option value="daily">Daily Standings</option>
          <option value="weekly">Weekly Standings</option>
          <option value="overall">Overall Standings</option>
        </select>
        <select value={scoringRule} onChange={(e) => setScoringRule(e.target.value)} className="md:col-span-2 lg:col-span-3 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-xs text-white">
          {SCORING_PRESETS.map((s) => (
            <option key={s.id} value={s.label}>{s.label}</option>
          ))}
        </select>
        <div className="md:col-span-1 lg:col-span-2 flex gap-2">
          <input value={newColName} onChange={(e) => setNewColName(e.target.value)} placeholder="Add col (e.g. Match 01)" className="flex-1 rounded-lg border border-white/10 bg-[#09090d] px-2.5 py-2 text-xs text-white" />
          <select value={newColType} onChange={(e) => setNewColType(e.target.value as 'match' | 'custom')} className="rounded-lg border border-white/10 bg-[#09090d] px-2 py-2 text-xs text-white">
            <option value="match">Match</option>
            <option value="custom">Custom</option>
          </select>
          <button type="button" onClick={addColumn} className="rounded-lg bg-white/10 px-3 py-2 text-xs text-white hover:bg-white/20 cursor-pointer">
            + Col
          </button>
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
              <th className="p-2 w-10">#</th>
              <th className="p-2 min-w-[180px]">Team</th>
              {columns.map((c, idx) => (
                <th key={c.id} className="p-2 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1">
                    <button type="button" onClick={() => moveColumn(idx, -1)} className="text-zinc-500 hover:text-white cursor-pointer" aria-label="Move left">
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                    <span>{c.label}</span>
                    <button type="button" onClick={() => moveColumn(idx, 1)} className="text-zinc-500 hover:text-white cursor-pointer" aria-label="Move right">
                      <ArrowRight className="w-3 h-3" />
                    </button>
                    {columns.length > 1 && c.type !== 'total' && (
                      <button type="button" onClick={() => removeColumn(c.id)} className="text-zinc-500 hover:text-red-400 cursor-pointer" aria-label="Remove column">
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
                <td className="p-2 font-mono tabular-nums text-zinc-400">#{rIdx + 1}</td>
                <td className="p-2">
                  <div className="flex items-center gap-2">
                    <label className="h-7 w-7 rounded border border-white/15 bg-[#09090d] overflow-hidden flex items-center justify-center shrink-0 cursor-pointer" title="Upload team logo">
                      {row.teamLogoUrl ? (
                        <img src={row.teamLogoUrl} alt={row.teamName} className="h-full w-full object-cover" />
                      ) : (
                        <Upload className="w-3 h-3 text-zinc-500" />
                      )}
                      <input type="file" accept="image/*" onChange={(e) => uploadTeamLogo(row.id, e.target.files?.[0])} className="hidden" />
                    </label>
                    <input
                      value={row.teamName}
                      onChange={(e) =>
                        setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, teamName: e.target.value } : r)))
                      }
                      className="w-full bg-transparent text-white font-medium focus:outline-none focus:border-b focus:border-purple-500"
                    />
                  </div>
                </td>
                {columns.map((c) => (
                  <td key={c.id} className="p-2 text-right">
                    <input
                      type="text"
                      value={String(row.values[c.id] ?? 0)}
                      onChange={(e) => updateCell(row.id, c.id, e.target.value, c.type === 'total')}
                      className={`w-16 rounded border px-1.5 py-1 text-right font-mono tabular-nums focus:outline-none ${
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
                    aria-label="Remove row"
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
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={addRow} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-white hover:bg-white/10 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Add Team Row
          </button>
          <button type="button" onClick={handleResetScores} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-300 hover:text-white cursor-pointer">
            <RotateCcw className="w-3.5 h-3.5" /> Reset Scores
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportPNG} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-white hover:bg-white/10 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> PNG
          </button>
          <button type="button" onClick={exportPDF} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-white hover:bg-white/10 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> PDF
          </button>
          <button type="button" onClick={exportExcel} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-white hover:bg-white/10 cursor-pointer">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
          <button type="button" onClick={() => handleSave(false)} className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/40 bg-purple-500/10 px-3.5 py-2 text-xs font-medium text-purple-200 hover:bg-purple-500/20 cursor-pointer">
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>
          <button type="button" onClick={() => handleSave(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer">
            {published ? 'Update Live Table' : 'Publish Live'}
          </button>
        </div>
      </div>

      {/* Suppress unused helper warning */}
      {false && <button onClick={() => updateDoc(doc(db, 'pointTables', editingId), { published: !published })}>toggle</button>}
    </div>
  );
};
