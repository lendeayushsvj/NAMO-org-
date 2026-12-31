import React, { useEffect, useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { Palette, RotateCcw, Save, Type, Upload } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { logAdminAction } from '../lib/firestoreService';
import {
  DEFAULT_BRANDING,
  DEFAULT_THEME,
  THEME_PRESETS,
} from '../lib/siteDefaults';
import { clampStr, compressImageToDataUrl } from '../lib/validation';
import type { BrandingConfig, ThemeConfig } from '../types';

interface Props {
  adminEmail: string;
  onFlash: (msg: string, isErr?: boolean) => void;
}

export const ThemeAndBrandingPanel: React.FC<Props> = ({ adminEmail, onFlash }) => {
  const { theme, branding } = useAuth();
  const [subTab, setSubTab] = useState<'theme' | 'branding'>('theme');
  const [draftTheme, setDraftTheme] = useState<ThemeConfig>(theme);
  const [draftBrand, setDraftBrand] = useState<BrandingConfig>(branding);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDraftTheme(theme);
  }, [theme]);

  useEffect(() => {
    setDraftBrand(branding);
  }, [branding]);

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    cb: (url: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 480, 110000);
      cb(compressed);
    } catch (err) {
      onFlash(err instanceof Error ? err.message : 'Image upload failed.', true);
    }
  };

  const handleSaveTheme = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'siteSettings', 'theme'), {
        key: 'theme',
        config: {
          presetId: clampStr(draftTheme.presetId, 40),
          presetName: clampStr(draftTheme.presetName, 80),
          bgColor: clampStr(draftTheme.bgColor, 20),
          surfaceColor: clampStr(draftTheme.surfaceColor, 20),
          primaryColor: clampStr(draftTheme.primaryColor, 20),
          secondaryColor: clampStr(draftTheme.secondaryColor, 20),
          textColor: clampStr(draftTheme.textColor, 20),
          fontFamily: clampStr(draftTheme.fontFamily, 80),
          buttonRadius: draftTheme.buttonRadius,
          bannerUrl: clampStr(draftTheme.bannerUrl, 120000),
          headerNote: clampStr(draftTheme.headerNote, 160),
          footerNote: clampStr(draftTheme.footerNote, 200),
          animationsEnabled: Boolean(draftTheme.animationsEnabled),
          expiresAt: clampStr(draftTheme.expiresAt || '', 40),
        },
        updatedAt: now,
      });
      await logAdminAction({
        action: 'Update Seasonal Theme',
        module: 'Customization',
        targetId: 'theme',
        targetLabel: draftTheme.presetName,
        details: `Activated theme "${draftTheme.presetName}". User profiles remain untouched.`,
        adminEmail,
      });
      onFlash(`Saved "${draftTheme.presetName}". Applied globally without altering user profiles.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteSettings/theme');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'siteSettings', 'branding'), {
        key: 'branding',
        config: {
          siteName: clampStr(draftBrand.siteName, 80),
          appName: clampStr(draftBrand.appName, 80),
          homepageHeading: clampStr(draftBrand.homepageHeading, 160),
          siteDescription: clampStr(draftBrand.siteDescription || '', 400),
          tagline: clampStr(draftBrand.tagline, 120),
          logoUrl: clampStr(draftBrand.logoUrl, 120000),
          faviconUrl: clampStr(draftBrand.faviconUrl, 120000),
          browserTitle: clampStr(draftBrand.browserTitle, 120),
          footerBranding: clampStr(draftBrand.footerBranding, 240),
          contactEmail: clampStr(draftBrand.contactEmail, 160),
          contactPhone: clampStr(draftBrand.contactPhone, 60),
          instagramUrl: clampStr(draftBrand.instagramUrl, 300),
          youtubeUrl: clampStr(draftBrand.youtubeUrl, 300),
          discordUrl: clampStr(draftBrand.discordUrl, 300),
          twitterUrl: clampStr(draftBrand.twitterUrl, 300),
        },
        updatedAt: now,
      });
      // Also keep public CMS contact & social in sync (keeps internal DB IDs untouched)
      await setDoc(
        doc(db, 'cmsContent', 'contact'),
        {
          sectionKey: 'contact',
          title: 'Contact & Operations',
          email: clampStr(draftBrand.contactEmail, 160),
          contactPhone: clampStr(draftBrand.contactPhone, 60),
          active: true,
          updatedAt: now,
        },
        { merge: true }
      );
      await setDoc(
        doc(db, 'cmsContent', 'social'),
        {
          sectionKey: 'social',
          title: 'Social Links',
          instagramUrl: clampStr(draftBrand.instagramUrl, 300),
          youtubeUrl: clampStr(draftBrand.youtubeUrl, 300),
          discordUrl: clampStr(draftBrand.discordUrl, 300),
          twitterUrl: clampStr(draftBrand.twitterUrl, 300),
          active: true,
          updatedAt: now,
        },
        { merge: true }
      );
      await logAdminAction({
        action: 'Update Website Branding',
        module: 'Branding',
        targetId: 'branding',
        targetLabel: draftBrand.siteName,
        details: `Updated site name "${draftBrand.siteName}" and tagline "${draftBrand.tagline}".`,
        adminEmail,
      });
      onFlash('Website branding updated live across header, hero, browser title, and footer.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteSettings/branding');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Theme & Website Branding</h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Switch seasonal presets or update branding globally while preserving all database records and user profiles.
          </p>
        </div>
        <div className="flex gap-1.5 rounded-lg border border-white/10 bg-[#09090d] p-1">
          <button
            type="button"
            onClick={() => setSubTab('theme')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              subTab === 'theme' ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            Seasonal Themes
          </button>
          <button
            type="button"
            onClick={() => setSubTab('branding')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              subTab === 'branding' ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            Name & Branding
          </button>
        </div>
      </div>

      {subTab === 'theme' ? (
        <form onSubmit={handleSaveTheme} className="space-y-6">
          {/* 8 Seasonal Presets */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {THEME_PRESETS.map((preset) => {
              const selected = draftTheme.presetId === preset.presetId;
              return (
                <button
                  key={preset.presetId}
                  type="button"
                  onClick={() => setDraftTheme({ ...preset, expiresAt: draftTheme.expiresAt || '' })}
                  className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-purple-400 bg-purple-600/15'
                      : 'border-white/10 bg-[#100f17] hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-2">
                    <span className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ backgroundColor: preset.bgColor }} />
                    <span className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ backgroundColor: preset.primaryColor }} />
                    <span className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ backgroundColor: preset.secondaryColor }} />
                  </div>
                  <div className="text-xs font-semibold text-white">{preset.presetName}</div>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4">
            <h3 className="text-sm font-semibold text-white">Customize Active Theme</h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
              {[
                { key: 'bgColor' as const, label: 'Background' },
                { key: 'surfaceColor' as const, label: 'Surface' },
                { key: 'primaryColor' as const, label: 'Primary Accent' },
                { key: 'secondaryColor' as const, label: 'Secondary' },
                { key: 'textColor' as const, label: 'Text Color' },
              ].map((c) => (
                <label key={c.key} className="space-y-1">
                  <span className="text-zinc-400 block">{c.label}</span>
                  <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#09090d] px-2 py-1.5">
                    <input
                      type="color"
                      value={draftTheme[c.key]}
                      onChange={(e) => setDraftTheme((p) => ({ ...p, [c.key]: e.target.value }))}
                      className="h-6 w-6 rounded border-0 bg-transparent cursor-pointer"
                    />
                    <span className="font-mono text-[11px] text-zinc-200">{draftTheme[c.key]}</span>
                  </div>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-zinc-400 block mb-1">Typography</label>
                <select
                  value={draftTheme.fontFamily}
                  onChange={(e) => setDraftTheme((p) => ({ ...p, fontFamily: e.target.value }))}
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                >
                  <option value="Outfit, Plus Jakarta Sans, sans-serif">Outfit / Modern Esports</option>
                  <option value="Inter, system-ui, sans-serif">Inter / Clean</option>
                  <option value="Orbitron, sans-serif">Geometric Gaming</option>
                  <option value="JetBrains Mono, monospace">Tactical Mono</option>
                </select>
              </div>
              <div>
                <label className="text-zinc-400 block mb-1">Button Style</label>
                <select
                  value={draftTheme.buttonRadius}
                  onChange={(e) =>
                    setDraftTheme((p) => ({
                      ...p,
                      buttonRadius: e.target.value as ThemeConfig['buttonRadius'],
                    }))
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                >
                  <option value="rounded-lg">Rounded</option>
                  <option value="rounded-full">Pill</option>
                  <option value="rounded-none">Sharp / Angular</option>
                </select>
              </div>
              <div>
                <label className="text-zinc-400 block mb-1">Auto-Expiry Date (Optional)</label>
                <input
                  type="datetime-local"
                  value={draftTheme.expiresAt || ''}
                  onChange={(e) => setDraftTheme((p) => ({ ...p, expiresAt: e.target.value }))}
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-zinc-400 block mb-1">Seasonal Header Note</label>
                <input
                  value={draftTheme.headerNote}
                  onChange={(e) => setDraftTheme((p) => ({ ...p, headerNote: e.target.value }))}
                  placeholder="e.g., Diwali Esports Championship Live!"
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1">Seasonal Footer Note</label>
                <input
                  value={draftTheme.footerNote}
                  onChange={(e) => setDraftTheme((p) => ({ ...p, footerNote: e.target.value }))}
                  placeholder="e.g., Season's Greetings from NAMO ORG"
                  className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <input
                value={draftTheme.bannerUrl}
                onChange={(e) => setDraftTheme((p) => ({ ...p, bannerUrl: e.target.value }))}
                placeholder="Seasonal Hero Banner URL (optional)"
                className="flex-1 min-w-[220px] rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
              />
              <label className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-zinc-200 hover:bg-white/10 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload Banner
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleImageUpload(e, (url) => setDraftTheme((p) => ({ ...p, bannerUrl: url })))}
                  className="hidden"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={draftTheme.animationsEnabled}
                onChange={(e) => setDraftTheme((p) => ({ ...p, animationsEnabled: e.target.checked }))}
              />
              Enable subtle seasonal transitions & animations
            </label>

            <div className="flex flex-wrap justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDraftTheme(DEFAULT_THEME)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3.5 py-2 text-xs text-zinc-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Default NAMO Theme
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {busy ? 'Publishing...' : 'Publish Seasonal Theme'}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSaveBranding} className="rounded-xl border border-white/10 bg-[#100f17] p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-zinc-400 block mb-1">Website Name</label>
              <input
                required
                value={draftBrand.siteName}
                onChange={(e) => setDraftBrand((p) => ({ ...p, siteName: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-zinc-400 block mb-1">App Display Name</label>
              <input
                required
                value={draftBrand.appName}
                onChange={(e) => setDraftBrand((p) => ({ ...p, appName: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-zinc-400 block mb-1">Homepage Heading</label>
              <input
                value={draftBrand.homepageHeading}
                onChange={(e) => setDraftBrand((p) => ({ ...p, homepageHeading: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-zinc-400 block mb-1">Tagline</label>
              <input
                value={draftBrand.tagline}
                onChange={(e) => setDraftBrand((p) => ({ ...p, tagline: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-zinc-400 block mb-1">Browser Tab Title</label>
              <input
                value={draftBrand.browserTitle}
                onChange={(e) => setDraftBrand((p) => ({ ...p, browserTitle: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-zinc-400 block mb-1">Footer Branding</label>
              <input
                value={draftBrand.footerBranding}
                onChange={(e) => setDraftBrand((p) => ({ ...p, footerBranding: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-zinc-400 block mb-1">Contact Email</label>
              <input
                value={draftBrand.contactEmail}
                onChange={(e) => setDraftBrand((p) => ({ ...p, contactEmail: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-zinc-400 block mb-1">Contact Phone</label>
              <input
                value={draftBrand.contactPhone}
                onChange={(e) => setDraftBrand((p) => ({ ...p, contactPhone: e.target.value }))}
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-zinc-400 block mb-1">Website / App Description (SEO & Hero Subtitle)</label>
              <textarea
                rows={2}
                value={draftBrand.siteDescription || ''}
                onChange={(e) => setDraftBrand((p) => ({ ...p, siteDescription: e.target.value }))}
                placeholder="Describe your esports platform..."
                className="w-full rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1.5">
              <label className="text-zinc-400 block">Organization Logo</label>
              <div className="flex items-center gap-2">
                <input
                  value={draftBrand.logoUrl}
                  onChange={(e) => setDraftBrand((p) => ({ ...p, logoUrl: e.target.value }))}
                  className="flex-1 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-zinc-200 hover:bg-white/10 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" /> Upload
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleImageUpload(e, (url) => setDraftBrand((p) => ({ ...p, logoUrl: url })))}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-zinc-400 block">App Icon / Favicon (Android, Desktop & Tab Icon)</label>
              <div className="flex items-center gap-2">
                <input
                  value={draftBrand.faviconUrl}
                  onChange={(e) => setDraftBrand((p) => ({ ...p, faviconUrl: e.target.value }))}
                  className="flex-1 rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white"
                />
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-zinc-200 hover:bg-white/10 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" /> Upload
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleImageUpload(e, (url) => setDraftBrand((p) => ({ ...p, faviconUrl: url })))}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <input value={draftBrand.instagramUrl} onChange={(e) => setDraftBrand((p) => ({ ...p, instagramUrl: e.target.value }))} placeholder="Instagram URL" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white" />
            <input value={draftBrand.youtubeUrl} onChange={(e) => setDraftBrand((p) => ({ ...p, youtubeUrl: e.target.value }))} placeholder="YouTube URL" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white" />
            <input value={draftBrand.discordUrl} onChange={(e) => setDraftBrand((p) => ({ ...p, discordUrl: e.target.value }))} placeholder="Discord URL" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white" />
            <input value={draftBrand.twitterUrl} onChange={(e) => setDraftBrand((p) => ({ ...p, twitterUrl: e.target.value }))} placeholder="Twitter / X URL" className="rounded-lg border border-white/10 bg-[#09090d] px-3 py-2 text-white" />
          </div>

          <div className="flex flex-wrap justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDraftBrand(DEFAULT_BRANDING)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3.5 py-2 text-xs text-zinc-300 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore Default NAMO Branding
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {busy ? 'Saving...' : 'Save Global Branding'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
