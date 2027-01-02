import React, { useEffect, useState } from 'react';
import { doc, getDoc, writeBatch } from 'firebase/firestore';
import {
  Bot,
  Calendar,
  CheckCircle2,
  Gamepad2,
  Gift,
  LayoutGrid,
  Megaphone,
  QrCode,
  Shield,
  Sparkles,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { pushNotification } from '../lib/firestoreService';
import type { AppRoute } from '../types';

export const UPDATE_CAMPAIGN_ID = 'v3_2027';
export const UPDATE_BONUS_POINTS = 500;
const SEEN_KEY = 'namo_whats_new_seen_v3_2027';

interface UpdateFeatureItem {
  title: string;
  desc: string;
  route?: AppRoute;
  action?: 'adminPopup';
  icon: React.ReactNode;
}

const NEW_FEATURES: UpdateFeatureItem[] = [
  {
    title: 'Unique QR Codes Everywhere',
    desc: 'Har tournament, scrim, lobby, coaching, ad contract, poll, video & profile ka alag scannable PNG QR code!',
    route: 'tournaments',
    icon: <QrCode className="w-4 h-4 text-sky-300" />,
  },
  {
    title: 'Live Coaching, Recording & Donations',
    desc: 'Low-MB 360p–720p live browser recording, game coach roles (email/@username) & Coach UPI donation box.',
    route: 'coaching',
    icon: <Sparkles className="w-4 h-4 text-pink-300" />,
  },
  {
    title: 'Community Hub: Polls, Slots & Paid Ads',
    desc: 'Time-slot scrim polls, slot checker + captain DM, friends/mutuals, ad contracts & staff-only videos.',
    route: 'communityHub',
    icon: <Users className="w-4 h-4 text-cyan-300" />,
  },
  {
    title: 'Google SEO + namo.org.in Share Links',
    desc: 'Canonical tags, sitemap.xml, robots.txt, JSON-LD schema & direct namo.org.in sharing + Created by {NAMO}SVJ.',
    route: 'profile',
    icon: <LayoutGrid className="w-4 h-4 text-emerald-300" />,
  },
  {
    title: 'Fast Gemini AI + Voice Mic Input',
    desc: 'Ultra-Fast & Top Pro AI toggle, Hindi/Hinglish/Marathi voice commands & 1-click Admin approval.',
    action: 'adminPopup',
    icon: <Bot className="w-4 h-4 text-purple-300" />,
  },
  {
    title: 'Winter Season 2027 + 100,000 Pts Rewards',
    desc: 'Live IST countdown, scrim eligibility tracker & 6–10 winners × 100,000 Premium Points.',
    route: 'profile',
    icon: <Calendar className="w-4 h-4 text-amber-300" />,
  },
  {
    title: '6 Free Mini Games & Festival Themes',
    desc: 'Daily Quiz, RPS, TTT, Memory Match + Diwali, Holi, Christmas, Winter & custom themes.',
    route: 'miniGames',
    icon: <Gamepad2 className="w-4 h-4 text-emerald-300" />,
  },
  {
    title: '3D Esports Arena & Admin Quick Popup',
    desc: 'Three.js 3D backdrop, clean {NAMO} ORG header, zero button overlap & 48+ instant staff tools.',
    route: 'home',
    icon: <Shield className="w-4 h-4 text-purple-300" />,
  },
];

interface UpdateAnnouncementPopupProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (route: AppRoute) => void;
  onOpenAdminPopup?: () => void;
}

export const UpdateAnnouncementPopup: React.FC<UpdateAnnouncementPopupProps> = ({
  open,
  onClose,
  onNavigate,
  onOpenAdminPopup,
}) => {
  const { user, profile, isAdmin, openAuthModal, refreshUserDocs, showLocalToast } = useAuth();
  const [claimed, setClaimed] = useState(false);
  const [checking, setChecking] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [broadcasting, setBroadcasting] = useState(false);
  const [broadcastDone, setBroadcastDone] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open || !user) {
      setClaimed(false);
      return;
    }
    setChecking(true);
    const claimId = `${UPDATE_CAMPAIGN_ID}_${user.uid}`;
    getDoc(doc(db, 'updateBonusClaims', claimId))
      .then((snap) => setClaimed(snap.exists()))
      .catch(() => setClaimed(false))
      .finally(() => setChecking(false));
  }, [open, user]);

  useEffect(() => {
    if (open) {
      try {
        localStorage.setItem(SEEN_KEY, '1');
      } catch {
        // ignore
      }
    }
  }, [open]);

  if (!open) return null;

  const handleClaim = async () => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (!user.emailVerified) {
      setErr('Please verify your email first to claim your 500 Premium Points.');
      return;
    }
    if (claimed || claiming) return;

    setClaiming(true);
    setErr('');
    setMsg('');
    try {
      const claimId = `${UPDATE_CAMPAIGN_ID}_${user.uid}`;
      const now = new Date().toISOString();
      const currentPts = Number(profile?.rewardPoints || 0);
      const batch = writeBatch(db);
      batch.set(doc(db, 'updateBonusClaims', claimId), {
        userId: user.uid,
        campaignId: UPDATE_CAMPAIGN_ID,
        points: UPDATE_BONUS_POINTS,
        createdAt: now,
      });
      batch.update(doc(db, 'users', user.uid), {
        rewardPoints: currentPts + UPDATE_BONUS_POINTS,
        updatedAt: now,
      });
      await batch.commit();

      setClaimed(true);
      setMsg(`🎉 +${UPDATE_BONUS_POINTS} Premium Points added straight to your wallet!`);
      showLocalToast({
        id: `claim_${Date.now()}`,
        title: '+500 Points Wallet Bonus Claimed!',
        message: 'Your Big Update Gift has been credited. Enjoy the new 3D NAMO ORG!',
        category: 'announcement',
        targetAudience: 'all',
        createdBy: 'NAMO ORG',
        createdAt: now,
      });
      void refreshUserDocs();
    } catch (error) {
      console.warn('Bonus claim error:', error);
      setErr('Could not claim right now — it may already be claimed on this account.');
    } finally {
      setClaiming(false);
    }
  };

  const handleBroadcastAll = async () => {
    if (!isAdmin || broadcasting) return;
    setBroadcasting(true);
    setErr('');
    try {
      await pushNotification({
        title: '🚀 BIG NAMO ORG 3D UPDATE + FREE 500 PTS!',
        message:
          'New 3D Arena, All Features Line (Normal vs PRO), Winter Season 2027 (100K Rewards), 6 Free Mini Games, Festival Themes, AI Mini Mod & Admin Popup are live! Open "What\'s New" to claim your FREE 500 Points wallet bonus!',
        category: 'announcement',
        targetAudience: 'all',
        targetRoute: 'home',
        createdBy: user?.email || 'Admin',
      });
      setBroadcastDone(true);
      setMsg('📢 Official announcement sent to ALL users (Notification Bell + Live Toast)!');
    } catch {
      setErr('Could not send broadcast right now. Please try again.');
    } finally {
      setBroadcasting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="What's New in NAMO ORG & 500 Points Gift"
      onClick={onClose}
    >
      <div
        className="namo-3d-enter w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-amber-400/50 bg-[#0b0d1a] shadow-[0_0_50px_rgba(245,158,11,0.25)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-amber-600/30 via-purple-900/45 to-sky-900/45 border-b border-white/10 px-5 py-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-300">
              <Megaphone className="w-3.5 h-3.5" /> Official Big Update Announcement
            </div>
            <h2 className="text-lg sm:text-2xl font-black text-white leading-tight">
              NAMO ORG 3D Update is LIVE! 🚀
            </h2>
            <p className="text-xs text-zinc-200">
              Check out everything newly added — and claim your <strong className="text-amber-300">FREE 500 Points</strong> wallet bonus!
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close update announcement"
            className="rounded-lg border border-white/15 bg-black/30 p-1.5 text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 500 Points Wallet Claim Hero */}
        <div className="px-5 pt-4">
          <div className="rounded-xl border border-amber-400/45 bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-purple-500/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-amber-500/25 border border-amber-400/50 p-2.5 text-amber-300 shrink-0">
                <Gift className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm sm:text-base font-black text-white">
                  +{UPDATE_BONUS_POINTS} Points Wallet Gift
                </div>
                <div className="text-[11px] text-amber-100/90 inline-flex items-center gap-1">
                  <Wallet className="w-3 h-3" />
                  Current Wallet: <strong>{Number(profile?.rewardPoints || 0).toLocaleString('en-IN')} pts</strong> · One-time claim
                </div>
              </div>
            </div>

            {claimed ? (
              <span className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-4 py-2 text-xs font-extrabold text-emerald-200 shrink-0">
                <CheckCircle2 className="w-4 h-4" /> 500 Pts Claimed ✓
              </span>
            ) : (
              <button
                type="button"
                disabled={claiming || checking}
                onClick={handleClaim}
                className="rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:opacity-95 disabled:opacity-60 shrink-0 cursor-pointer"
              >
                {!user
                  ? 'Sign In & Claim 500 Pts'
                  : claiming
                    ? 'Crediting...'
                    : 'Claim 500 Points 🎁'}
              </button>
            )}
          </div>

          {msg && (
            <div className="mt-2.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-100">
              {msg}
            </div>
          )}
          {err && (
            <div className="mt-2.5 rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-100">
              {err}
            </div>
          )}
        </div>

        {/* New Features Checklist */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
            What's New in This Update ({NEW_FEATURES.length} Upgrades)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {NEW_FEATURES.map((f) => (
              <button
                key={f.title}
                type="button"
                onClick={() => {
                  if (f.action === 'adminPopup' && onOpenAdminPopup) onOpenAdminPopup();
                  else if (f.route) onNavigate(f.route);
                  onClose();
                }}
                className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-[#121528] p-3 text-left hover:border-sky-400/45 transition cursor-pointer"
              >
                <div className="mt-0.5 shrink-0">{f.icon}</div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white leading-snug">{f.title}</div>
                  <div className="text-[11px] text-zinc-400 mt-0.5 leading-snug">{f.desc}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Footer with Admin 1-Click Broadcast */}
        <div className="border-t border-white/10 bg-[#080a14] px-5 py-3 flex flex-wrap items-center justify-between gap-2">
          {isAdmin ? (
            <button
              type="button"
              disabled={broadcasting || broadcastDone}
              onClick={handleBroadcastAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/45 bg-sky-500/20 px-3 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/30 disabled:opacity-60 cursor-pointer"
            >
              <Megaphone className="w-3.5 h-3.5" />
              {broadcastDone ? 'Sent to Everyone ✓' : broadcasting ? 'Sending...' : 'Notify All Users (Bell + Toast)'}
            </button>
          ) : (
            <span className="text-[11px] text-zinc-400">Open "What's New" anytime from the top bar.</span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-white/10 px-4 py-1.5 text-xs font-bold text-white hover:bg-white/15 cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};

export function shouldAutoOpenWhatsNew(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== '1';
  } catch {
    return false;
  }
}

export const WhatsNewInlineStrip: React.FC<{ onOpen: () => void }> = ({ onOpen }) => (
  <button
    type="button"
    onClick={onOpen}
    className="w-full flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/45 bg-gradient-to-r from-amber-600/25 via-purple-900/35 to-sky-900/35 px-4 py-3 text-left shadow-lg hover:border-amber-300 transition cursor-pointer"
  >
    <div className="flex items-center gap-2.5 min-w-0">
      <Gift className="w-5 h-5 text-amber-300 shrink-0" />
      <div className="min-w-0">
        <div className="text-xs sm:text-sm font-black text-white truncate">
          🚀 NEW UPDATE LIVE: Unique QR Codes, Live Coaching, Polls, SEO &amp; Fast AI!
        </div>
        <div className="text-[11px] text-amber-200 truncate">
          Created by {'{NAMO}SVJ'} · Tap to view all updates &amp; claim FREE 500 Points!
        </div>
      </div>
    </div>
    <span className="rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-black text-slate-950 shrink-0">
      Claim 500 Pts →
    </span>
  </button>
);
