import React, { useState } from 'react';
import {
  ArrowDownCircle,
  CheckCircle2,
  Download,
  Globe,
  Monitor,
  Smartphone,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { NAMO_LOGO_URL } from '../lib/validation';

type PlatformKey = 'android' | 'ios' | 'web' | 'desktop';

const PLATFORM_GUIDES: Record<PlatformKey, { title: string; steps: string[] }> = {
  android: {
    title: 'Download on Android',
    steps: [
      'Open this site in Google Chrome on your Android phone.',
      'Tap the 3-dot menu icon (⋮) in the top-right corner.',
      'Tap "Install app" or "Add to Home screen".',
      'Confirm to launch the app directly from your home screen with notifications enabled.',
    ],
  },
  ios: {
    title: 'Download on iOS (iPhone / iPad)',
    steps: [
      'Open this site in Safari on your iPhone or iPad.',
      'Tap the Share icon at the bottom of the screen.',
      'Scroll down and tap "Add to Home Screen".',
      'Tap "Add" in the top-right corner to install the app icon.',
    ],
  },
  web: {
    title: 'Launch Web App',
    steps: [
      'You are already using the live Web App with real-time database sync.',
      'Bookmark this page (Ctrl+D / Cmd+D) for instant access anytime.',
      'Enable push notifications using the bell icon at the top to never miss scrim alerts.',
    ],
  },
  desktop: {
    title: 'Download on Desktop (Windows / Mac)',
    steps: [
      'Open this site in Google Chrome or Microsoft Edge.',
      'Click the Install icon inside the right side of the browser address bar.',
      'Or open the browser menu → "Save and share" → "Install app".',
      'The app opens in its own dedicated window like native desktop software.',
    ],
  },
};

export const DownloadAppBar: React.FC = () => {
  const { branding } = useAuth();
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState<PlatformKey | null>(null);
  const [installedMsg, setInstalledMsg] = useState(false);

  const appName = branding.appName || branding.siteName || 'NAMO ORG';
  const appIcon = branding.faviconUrl || branding.logoUrl || NAMO_LOGO_URL;

  const handlePlatformClick = async (platform: PlatformKey) => {
    if ((platform === 'android' || platform === 'desktop') && isInstallable) {
      await install();
      setInstalledMsg(true);
      return;
    }
    setGuideOpen(platform);
  };

  return (
    <section
      id="download-app-section"
      className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pt-6 pb-2"
    >
      <div className="relative overflow-hidden rounded-2xl border border-purple-500/35 bg-gradient-to-r from-[#140f24] via-[#100f17] to-[#111524] p-5 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            <img
              src={appIcon}
              alt={`${appName} icon`}
              className="h-14 w-14 rounded-2xl object-cover border border-white/15 shrink-0 bg-[#09090d]"
              referrerPolicy="no-referrer"
            />
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-purple-300">
                <ArrowDownCircle className="w-3.5 h-3.5 animate-bounce" />
                Download Now — Available Everywhere
              </div>
              <h2 className="mt-0.5 text-lg sm:text-xl font-bold text-white">
                Get the {appName} App
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                Install directly on Android, iOS, Desktop, or use Web App for instant scrim reminders and live scores.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void handlePlatformClick('android')}
              className="inline-flex items-center gap-2 rounded-lg bg-purple-600 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-purple-500 transition-colors cursor-pointer"
            >
              <Smartphone className="w-4 h-4" />
              Android
            </button>
            <button
              type="button"
              onClick={() => void handlePlatformClick('ios')}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-purple-300" />
              iOS
            </button>
            <button
              type="button"
              onClick={() => void handlePlatformClick('web')}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Globe className="w-4 h-4 text-emerald-300" />
              Web App
            </button>
            <button
              type="button"
              onClick={() => void handlePlatformClick('desktop')}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Monitor className="w-4 h-4 text-sky-300" />
              Desktop
            </button>
          </div>
        </div>

        {(isInstalled || installedMsg) && (
          <div className="mt-3 inline-flex items-center gap-1.5 text-xs text-emerald-300">
            <CheckCircle2 className="w-4 h-4" />
            <span>{appName} is installed on this device.</span>
          </div>
        )}
      </div>

      {guideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-purple-500/35 bg-[#11101a] p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-purple-300">
                  {appName} App Install
                </div>
                <h3 className="text-lg font-bold text-white mt-0.5">
                  {PLATFORM_GUIDES[guideOpen].title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(null)}
                aria-label="Close download instructions"
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ol className="space-y-2.5 text-xs text-zinc-200 leading-relaxed list-decimal list-inside">
              {PLATFORM_GUIDES[guideOpen].steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setGuideOpen(null)}
                className="rounded-lg bg-purple-600 px-5 py-2 text-xs font-semibold text-white hover:bg-purple-500 cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
