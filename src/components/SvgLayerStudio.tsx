import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, Layers, X } from 'lucide-react';
import { sanitizeSvgMarkup } from '../lib/validation';

interface LayerItem {
  id: string;
  label: string;
  visible: boolean;
  color: string;
}

interface SvgLayerStudioProps {
  initialTeamName?: string;
  initialTag?: string;
  onSaveLogo: (svgDataUrl: string) => void;
  onClose: () => void;
}

export const SvgLayerStudio: React.FC<SvgLayerStudioProps> = ({
  initialTeamName = 'NAMO SQUAD',
  initialTag = 'NM',
  onSaveLogo,
  onClose,
}) => {
  const [teamText, setTeamText] = useState(initialTeamName.toUpperCase().slice(0, 14));
  const [tagText, setTagText] = useState(initialTag.toUpperCase().slice(0, 4));
  const [subText, setSubText] = useState('ESPORTS');

  const [layers, setLayers] = useState<LayerItem[]>([
    { id: 'bg', label: 'Background Hex Frame', visible: true, color: '#0f0c18' },
    { id: 'accent', label: 'Outer Purple Crest', visible: true, color: '#7c3aed' },
    { id: 'wings', label: 'Diagonal Blade Wings', visible: true, color: '#a855f7' },
    { id: 'shield', label: 'Inner Core Shield', visible: true, color: '#181426' },
    { id: 'tag', label: 'Monogram Tag Text', visible: true, color: '#ffffff' },
    { id: 'title', label: 'Team Name Ribbon', visible: true, color: '#f4f4f7' },
  ]);

  const moveLayer = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= layers.length) return;
    setLayers((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const toggleLayer = (id: string) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)));
  };

  const updateLayerColor = (id: string, color: string) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, color } : l)));
  };

  const rawSvg = useMemo(() => {
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const groupMarkup: Record<string, (color: string) => string> = {
      bg: (c) =>
        `<g data-layer="bg"><rect width="400" height="400" rx="48" fill="${c}" /></g>`,
      accent: (c) =>
        `<g data-layer="accent"><path d="M200 32 L344 104 V236 C344 306 280 352 200 374 C120 352 56 306 56 236 V104 Z" fill="none" stroke="${c}" stroke-width="14" stroke-linejoin="round" /></g>`,
      wings: (c) =>
        `<g data-layer="wings"><polygon points="44,126 112,88 94,162 44,196" fill="${c}" opacity="0.92" /><polygon points="356,126 288,88 306,162 356,196" fill="${c}" opacity="0.92" /></g>`,
      shield: (c) =>
        `<g data-layer="shield"><path d="M200 58 L318 118 V228 C318 286 266 326 200 344 C134 326 82 286 82 228 V118 Z" fill="${c}" stroke="#ffffff" stroke-opacity="0.14" stroke-width="2" /></g>`,
      tag: (c) =>
        `<g data-layer="tag"><text x="200" y="218" text-anchor="middle" fill="${c}" font-family="Outfit, Arial, sans-serif" font-weight="700" font-size="94" letter-spacing="4">${esc(tagText || 'NM')}</text></g>`,
      title: (c) =>
        `<g data-layer="title"><rect x="74" y="262" width="252" height="46" rx="8" fill="#09090d" stroke="#7c3aed" stroke-width="2" /><text x="200" y="291" text-anchor="middle" fill="${c}" font-family="Outfit, Arial, sans-serif" font-weight="700" font-size="22" letter-spacing="2">${esc(teamText || 'SQUAD')}</text><text x="200" y="328" text-anchor="middle" fill="#c4b5fd" font-family="Plus Jakarta Sans, Arial, sans-serif" font-weight="600" font-size="13" letter-spacing="4">${esc(subText || 'ESPORTS')}</text></g>`,
    };

    const body = layers
      .filter((l) => l.visible)
      .map((l) => groupMarkup[l.id]?.(l.color) || '')
      .join('\n  ');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">\n  ${body}\n</svg>`;
  }, [layers, tagText, teamText, subText]);

  const sanitizedPreviewUrl = useMemo(() => {
    const clean = sanitizeSvgMarkup(rawSvg);
    return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(clean)))}`;
  }, [rawSvg]);

  const handleExportSvg = () => {
    const clean = sanitizeSvgMarkup(rawSvg);
    const blob = new Blob([clean], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(teamText || 'namo-crest').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-4xl rounded-xl border border-white/10 bg-[#111019] p-6 my-8">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-purple-400" />
            <div>
              <h2 className="text-lg font-semibold text-white">Team Crest Layer Studio</h2>
              <p className="text-xs text-zinc-400">
                Toggle layers, reorder depth, edit text live, and export clean SVG logos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
            aria-label="Close layer studio"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Preview Canvas */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-full aspect-square max-w-[300px] rounded-xl border border-white/10 bg-[#09090d] p-4 flex items-center justify-center">
              <img
                src={sanitizedPreviewUrl}
                alt="Live editable team crest preview"
                className="w-full h-full object-contain"
              />
            </div>

            <div className="mt-4 w-full space-y-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Monogram Tag (max 4)</label>
                <input
                  type="text"
                  value={tagText}
                  onChange={(e) => setTagText(e.target.value.slice(0, 4).toUpperCase())}
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Team Name (max 14)</label>
                <input
                  type="text"
                  value={teamText}
                  onChange={(e) => setTeamText(e.target.value.slice(0, 14).toUpperCase())}
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Subtitle</label>
                <input
                  type="text"
                  value={subText}
                  onChange={(e) => setSubText(e.target.value.slice(0, 14).toUpperCase())}
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Layer Stack */}
          <div className="lg:col-span-7 flex flex-col">
            <h3 className="text-sm font-medium text-zinc-200 mb-3">Layers (Bottom to Top)</h3>
            <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#09090d]">
              {layers.map((layer, idx) => (
                <div key={layer.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleLayer(layer.id)}
                      className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                        layer.visible ? 'text-purple-300 bg-purple-500/15' : 'text-zinc-500 bg-white/5'
                      }`}
                      aria-label={`Toggle ${layer.label}`}
                    >
                      {layer.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    <span className={`text-sm truncate ${layer.visible ? 'text-white' : 'text-zinc-500 line-through'}`}>
                      {layer.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="color"
                      value={layer.color}
                      onChange={(e) => updateLayerColor(layer.id, e.target.value)}
                      className="h-7 w-7 rounded border border-white/15 bg-transparent cursor-pointer"
                      aria-label={`Color for ${layer.label}`}
                    />
                    <button
                      type="button"
                      onClick={() => moveLayer(idx, -1)}
                      disabled={idx === 0}
                      className="p-1 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                      aria-label="Move layer down"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayer(idx, 1)}
                      disabled={idx === layers.length - 1}
                      className="p-1 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                      aria-label="Move layer up"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={handleExportSvg}
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Export .SVG
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveLogo(sanitizedPreviewUrl);
                  onClose();
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-5 py-2 text-sm font-semibold text-white hover:bg-purple-500 transition-colors cursor-pointer"
              >
                Use as Team Logo
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
