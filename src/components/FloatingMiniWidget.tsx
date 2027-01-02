import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  Clock,
  Download,
  Globe,
  LayoutGrid,
  Monitor,
  Square,
  Trophy,
  User,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { MatchResultModal } from './MatchResultModal';
import type { AppRoute, EsportsEvent, LeaderboardEntry } from '../types';

interface FloatingMiniWidgetProps {
  events: EsportsEvent[];
  leaderboard: LeaderboardEntry[];
  onNavigate: (route: AppRoute) => void;
  onOpenEvent: (ev: EsportsEvent) => void;
}

export const FloatingMiniWidget: React.FC<FloatingMiniWidgetProps> = ({
  events,
  leaderboard,
  onNavigate,
  onOpenEvent,
}) => {
  const { user, profile, sessionMinutes, unreadNotifCount, t } = useAuth();
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<'home' | 'record'>('home');
  const [resultModalOpen, setResultModalOpen] = useState(false);

  // Quick Low-MB Match Recorder state
  const [recording, setRecording] = useState(false);
  const [recordMode, setRecordMode] = useState<'screen' | 'camera'>('camera');
  const [recordSecs, setRecordSecs] = useState(0);
  const [recordErr, setRecordErr] = useState('');
  const [recordedUrl, setRecordedUrl] = useState('');
  const [recordedSizeMb, setRecordedSizeMb] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const liveEvent = events.find((e) => !e.isDraft && (e.status === 'live' || e.status === 'open'));
  const top3 = [...leaderboard]
    .filter((l) => l.period === 'overall')
    .sort((a, b) => b.officialTotal - a.officialTotal)
    .slice(0, 3);

  const stopTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopTracks();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, []);

  const startRecording = async (mode: 'screen' | 'camera') => {
    setRecordErr('');
    setRecordMode(mode);
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl('');
      setRecordedSizeMb('');
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
      setRecordErr('Recording is not supported in this browser.');
      return;
    }

    try {
      let stream: MediaStream;
      if (mode === 'screen' && typeof navigator.mediaDevices.getDisplayMedia === 'function') {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 20 } },
          audio: true,
        });
      } else {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 20 } },
          audio: true,
        });
      }
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 450_000 })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType || 'video/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
        setRecordedSizeMb((blob.size / (1024 * 1024)).toFixed(2));
        setRecording(false);
        stopTracks();
      };

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      });

      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      setRecording(true);
      setRecordSecs(0);
      timerRef.current = window.setInterval(() => setRecordSecs((s) => s + 1), 1000);
    } catch {
      setRecordErr(
        mode === 'screen'
          ? 'Screen capture denied or unavailable on this phone browser. Try Camera Clip!'
          : 'Camera/mic permission denied. Allow permission and try again.'
      );
      stopTracks();
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      setRecording(false);
      stopTracks();
    }
  };

  const formatTimer = (s: number) => {
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  };

  return (
    <>
      <div className="fixed bottom-4 left-4 z-30">
        {!expanded ? (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex items-center gap-2 rounded-full border border-purple-500/40 bg-[#12101d]/95 px-3.5 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur-md hover:border-purple-400 cursor-pointer"
          >
            {recording ? (
              <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse" />
            ) : (
              <LayoutGrid className="w-3.5 h-3.5 text-purple-300" />
            )}
            <span>{recording ? `REC ${formatTimer(recordSecs)}` : t('widget.title')}</span>
            {unreadNotifCount > 0 && !recording && (
              <span className="rounded-full bg-purple-600 px-1.5 text-[10px]">{unreadNotifCount}</span>
            )}
          </button>
        ) : (
          <div className="w-76 max-w-[calc(100vw-2rem)] max-h-[75dvh] overflow-y-auto overscroll-contain rounded-2xl border border-purple-500/40 bg-[#11101a]/95 p-3.5 shadow-2xl backdrop-blur-md space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-bold text-white flex items-center gap-1.5">
                <LayoutGrid className="w-3.5 h-3.5 text-purple-300" />
                {t('widget.title')}
              </span>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Minimize quick widget"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Popup Tabs */}
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-black/30 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setTab('home')}
                className={`rounded-md py-1.5 cursor-pointer ${
                  tab === 'home' ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Quick Hub
              </button>
              <button
                type="button"
                onClick={() => setTab('record')}
                className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 cursor-pointer ${
                  tab === 'record' ? 'bg-rose-600 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Video className="w-3 h-3" /> {recording ? formatTimer(recordSecs) : 'Record'}
              </button>
            </div>

            {tab === 'home' ? (
              <>
                {liveEvent && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenEvent(liveEvent);
                      setExpanded(false);
                    }}
                    className="block w-full rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-left hover:bg-emerald-500/15 cursor-pointer"
                  >
                    <div className="text-[10px] font-semibold uppercase text-emerald-300">
                      {liveEvent.status === 'live' ? 'Live Now' : 'Upcoming'}
                    </div>
                    <div className="font-semibold text-white truncate">{liveEvent.title}</div>
                    <div className="text-[10px] text-zinc-300 mt-0.5">
                      {liveEvent.eventDate} · {liveEvent.eventTime || 'TBA'}
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setResultModalOpen(true);
                    setExpanded(false);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-gradient-to-r from-amber-500/20 to-orange-500/20 px-3 py-2 text-[11px] font-extrabold text-amber-200 hover:from-amber-500/30 hover:to-orange-500/30 cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-300" />
                  Submit Match-End Score (SS)
                </button>

                {top3.length > 0 && (
                  <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase text-amber-300">
                      <Trophy className="w-3 h-3" /> Mini Leaderboard
                    </div>
                    {top3.map((row, idx) => (
                      <div key={row.id} className="flex items-center justify-between text-[11px]">
                        <span className="truncate text-zinc-200">
                          #{idx + 1} {row.teamName}
                        </span>
                        <span className="font-mono text-purple-300">{row.officialTotal}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-[11px]">
                  <span className="flex items-center gap-1 text-zinc-300">
                    <Clock className="w-3 h-3 text-cyan-300" /> {t('widget.session')}
                  </span>
                  <span className="font-mono text-white">
                    {sessionMinutes}m{' '}
                    {profile?.totalOnlineMinutes ? `(Total ${profile.totalOnlineMinutes}m)` : ''}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('rewards');
                      setExpanded(false);
                    }}
                    className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-[10px] font-medium text-white hover:bg-purple-500/20 cursor-pointer"
                  >
                    Tasks
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('updates');
                      setExpanded(false);
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-[10px] font-medium text-white hover:bg-purple-500/20 cursor-pointer"
                  >
                    <Bell className="w-3 h-3" /> {unreadNotifCount}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('profile');
                      setExpanded(false);
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-[10px] font-medium text-white hover:bg-purple-500/20 cursor-pointer"
                  >
                    <User className="w-3 h-3" /> {user ? 'Me' : 'Login'}
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-2.5">
                <p className="text-[11px] text-zinc-300 leading-snug">
                  Record a Low-MB (360p) match clip &amp; share directly to your squad group or submit with your point table SS.
                </p>

                {!recording ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void startRecording('screen')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600/90 px-2.5 py-2 text-[11px] font-bold text-white hover:bg-rose-500 cursor-pointer"
                    >
                      <Monitor className="w-3.5 h-3.5" /> Screen Rec
                    </button>
                    <button
                      type="button"
                      onClick={() => void startRecording('camera')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600/90 px-2.5 py-2 text-[11px] font-bold text-white hover:bg-sky-500 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" /> Camera Clip
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-2.5">
                    <span className="inline-flex items-center gap-2 font-mono font-bold text-red-200">
                      <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse" />
                      {recordMode === 'screen' ? 'SCREEN' : 'CAM'} · {formatTimer(recordSecs)}
                    </span>
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[10px] font-extrabold text-white cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" /> Stop
                    </button>
                  </div>
                )}

                {recordErr && (
                  <div className="rounded-lg border border-amber-400/35 bg-amber-500/10 p-2 text-[10px] text-amber-200">
                    {recordErr}
                  </div>
                )}

                {recordedUrl && (
                  <div className="space-y-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-2.5">
                    <video
                      src={recordedUrl}
                      controls
                      className="w-full max-h-32 rounded-lg bg-black"
                    />
                    <div className="text-[10px] text-emerald-200 font-medium">
                      Clip ready · {recordedSizeMb} MB (Low-MB 360p)
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <a
                        href={recordedUrl}
                        download={`namo-match-clip-${Date.now()}.webm`}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-500 px-2 py-1.5 text-[10px] font-extrabold text-slate-950"
                      >
                        <Download className="w-3 h-3" /> Save Clip
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate('worldChat');
                          setExpanded(false);
                        }}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-sky-600 px-2 py-1.5 text-[10px] font-bold text-white cursor-pointer"
                      >
                        <Globe className="w-3 h-3" /> Group Chat
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setResultModalOpen(true);
                    setExpanded(false);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-2 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5" /> Open Point Table SS Box
                </button>
              </div>
            )}

            <p className="text-[10px] text-zinc-500 leading-snug">
              Low-MB clips stay on your device until you save or share them in your squad group.
            </p>
          </div>
        )}
      </div>

      <MatchResultModal
        open={resultModalOpen}
        onClose={() => setResultModalOpen(false)}
        events={events}
        defaultEventTitle={liveEvent?.title || ''}
      />
    </>
  );
};
