import React, { useMemo, useState } from 'react';
import {
  Award,
  Ban,
  Bell,
  Bot,
  Calendar,
  Crown,
  Database,
  FileText,
  Gamepad2,
  Gift,
  Handshake,
  HardDriveDownload,
  History,
  Image as ImageIcon,
  KeyRound,
  Layers,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  Palette,
  Pin,
  Radio,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Table2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { AdminTab } from './AdminPanel';

interface AdminQuickPopupProps {
  open: boolean;
  onClose: () => void;
  onOpenAdminTab: (tab: AdminTab) => void;
  onOpenModerator?: () => void;
  onOpenWorkspace?: () => void;
}

interface QuickItem {
  id: AdminTab;
  label: string;
  cat: 'Staff & Sub-Admin' | 'Season & Games' | 'Events & Scrims' | 'Users & Chat' | 'AI & Safety' | 'Design & CMS' | 'System';
  icon: React.ReactNode;
  founderOnly?: boolean;
  highlight?: boolean;
}

export const AdminQuickPopup: React.FC<AdminQuickPopupProps> = ({
  open,
  onClose,
  onOpenAdminTab,
  onOpenModerator,
  onOpenWorkspace,
}) => {
  const { isAdmin, isFounderAdmin, isCoAdmin, coAdminEntry, isAuthorizedModerator } = useAuth();
  const [search, setSearch] = useState('');
  const [activeCat, setActiveCat] = useState<string>('All');

  const items: QuickItem[] = useMemo(
    () => [
      { id: 'overview', label: 'Overview & Stats', cat: 'Staff & Sub-Admin', icon: <LayoutDashboard className="w-4 h-4 text-sky-300" />, highlight: true },
      { id: 'moderators', label: 'Co-Admins & Mods', cat: 'Staff & Sub-Admin', icon: <ShieldCheck className="w-4 h-4 text-emerald-300" />, highlight: true },
      { id: 'roles', label: 'Multi-Role Manager', cat: 'Staff & Sub-Admin', icon: <Shield className="w-4 h-4 text-purple-300" />, highlight: true },
      { id: 'pinAndOg', label: 'Pinned & OG AI', cat: 'Staff & Sub-Admin', icon: <Pin className="w-4 h-4 text-amber-300" />, highlight: true },

      { id: 'seasonMgr', label: 'Season Management', cat: 'Season & Games', icon: <Calendar className="w-4 h-4 text-sky-300" />, highlight: true },
      { id: 'festivalThemesMgr', label: 'Festival Themes', cat: 'Season & Games', icon: <Palette className="w-4 h-4 text-pink-300" /> },
      { id: 'seasonRewardsMgr', label: 'Grand Rewards (100K)', cat: 'Season & Games', icon: <Gift className="w-4 h-4 text-amber-300" /> },
      { id: 'scrimEligibilityMgr', label: 'Scrims Eligibility', cat: 'Season & Games', icon: <Trophy className="w-4 h-4 text-emerald-300" /> },
      { id: 'miniGamesMgr', label: 'Mini Games Mgmt', cat: 'Season & Games', icon: <Gamepad2 className="w-4 h-4 text-purple-300" /> },

      { id: 'events', label: 'Tournaments & Scrims', cat: 'Events & Scrims', icon: <Trophy className="w-4 h-4" /> },
      { id: 'scrimScheduler', label: 'Scrim Scheduler & Share', cat: 'Events & Scrims', icon: <Calendar className="w-4 h-4" /> },
      { id: 'qualifierBuilder', label: 'Qualifier & Formats', cat: 'Events & Scrims', icon: <Layers className="w-4 h-4" /> },
      { id: 'registrations', label: 'Registrations & Slots', cat: 'Events & Scrims', icon: <KeyRound className="w-4 h-4" /> },
      { id: 'bookings', label: 'Slot Bookings (IDs)', cat: 'Events & Scrims', icon: <KeyRound className="w-4 h-4" /> },
      { id: 'idp', label: 'IDP Control Panel', cat: 'Events & Scrims', icon: <KeyRound className="w-4 h-4 text-amber-300" /> },
      { id: 'pointTables', label: 'Point Table Builder', cat: 'Events & Scrims', icon: <Table2 className="w-4 h-4" /> },
      { id: 'leaderboard', label: 'Leaderboard & Audit', cat: 'Events & Scrims', icon: <Database className="w-4 h-4" /> },
      { id: 'certificates', label: 'Certificate Builder', cat: 'Events & Scrims', icon: <Award className="w-4 h-4" /> },
      { id: 'lineupManager', label: 'Lineup Manager', cat: 'Events & Scrims', icon: <Users className="w-4 h-4" /> },
      { id: 'wizardDrafts', label: 'Wizard & Drafts', cat: 'Events & Scrims', icon: <FileText className="w-4 h-4" /> },

      { id: 'users', label: 'Users & Bans', cat: 'Users & Chat', icon: <Users className="w-4 h-4" /> },
      { id: 'teams', label: 'Teams', cat: 'Users & Chat', icon: <Ban className="w-4 h-4" /> },
      { id: 'analytics', label: 'Live DAU Analytics', cat: 'Users & Chat', icon: <Users className="w-4 h-4 text-emerald-300" /> },
      { id: 'chatMod', label: 'World Chat Mod', cat: 'Users & Chat', icon: <MessageSquare className="w-4 h-4" /> },
      { id: 'support', label: 'Support Chat', cat: 'Users & Chat', icon: <MessageSquare className="w-4 h-4" /> },
      { id: 'notifications', label: 'Notifications', cat: 'Users & Chat', icon: <Bell className="w-4 h-4" /> },
      { id: 'premium', label: 'Premium Inquiries', cat: 'Users & Chat', icon: <Crown className="w-4 h-4 text-amber-300" /> },
      { id: 'premiumEconomy', label: 'Prices & Coupons', cat: 'Users & Chat', icon: <Gift className="w-4 h-4" /> },
      { id: 'tasks', label: 'Tasks & Referrals', cat: 'Users & Chat', icon: <Gift className="w-4 h-4" /> },
      { id: 'collabs', label: 'Collaborations', cat: 'Users & Chat', icon: <Handshake className="w-4 h-4" /> },

      { id: 'aiMiniModMgr', label: 'AI Mini Mod & Flags', cat: 'AI & Safety', icon: <Bot className="w-4 h-4 text-emerald-300" /> },
      { id: 'namoAi', label: 'NAMO AI Manager', cat: 'AI & Safety', icon: <Bot className="w-4 h-4 text-purple-300" /> },
      { id: 'aiReports', label: 'AI Daily Reports', cat: 'AI & Safety', icon: <Sparkles className="w-4 h-4 text-cyan-300" /> },

      { id: 'themeBranding', label: 'Theme & Branding', cat: 'Design & CMS', icon: <Palette className="w-4 h-4" /> },
      { id: 'themeBuilder2', label: 'Theme Builder 2.0', cat: 'Design & CMS', icon: <Palette className="w-4 h-4" /> },
      { id: 'posterEditor', label: 'Poster Editor (IMG)', cat: 'Design & CMS', icon: <ImageIcon className="w-4 h-4" /> },
      { id: 'mediaHub', label: 'Media & GIF Hub', cat: 'Design & CMS', icon: <ImageIcon className="w-4 h-4" /> },
      { id: 'gamesTemplates', label: 'Games & Templates', cat: 'Design & CMS', icon: <Gamepad2 className="w-4 h-4" /> },
      { id: 'cms', label: 'Website CMS', cat: 'Design & CMS', icon: <FileText className="w-4 h-4" /> },
      { id: 'ads', label: 'Advertisement Mode', cat: 'Design & CMS', icon: <Megaphone className="w-4 h-4" /> },
      { id: 'updatesMgr', label: 'Update Center Mgr', cat: 'Design & CMS', icon: <Megaphone className="w-4 h-4" /> },
      { id: 'socialMgr', label: 'Social Media Links', cat: 'Design & CMS', icon: <Bell className="w-4 h-4" /> },
      { id: 'streams', label: 'Live Streams', cat: 'Design & CMS', icon: <Radio className="w-4 h-4" /> },

      { id: 'maintenance', label: 'Maintenance Flags', cat: 'System', icon: <ShieldCheck className="w-4 h-4 text-amber-300" /> },
      { id: 'recorder', label: 'Screen Recorder', cat: 'System', icon: <Radio className="w-4 h-4" /> },
      { id: 'archiveLogs', label: 'Archive & Audit Filter', cat: 'System', icon: <History className="w-4 h-4" /> },
      { id: 'logs', label: 'Activity Logs', cat: 'System', icon: <History className="w-4 h-4" /> },
      { id: 'backup', label: 'Backup & Recovery', cat: 'System', icon: <HardDriveDownload className="w-4 h-4 text-sky-300" />, founderOnly: true },
    ],
    []
  );

  const categories = ['All', 'Staff & Sub-Admin', 'Season & Games', 'Events & Scrims', 'Users & Chat', 'AI & Safety', 'Design & CMS', 'System'];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (item.founderOnly && !isFounderAdmin) return false;
      if (activeCat !== 'All' && item.cat !== activeCat) return false;
      if (!q) return true;
      return item.label.toLowerCase().includes(q) || item.cat.toLowerCase().includes(q);
    });
  }, [items, search, activeCat, isFounderAdmin]);

  if (!open || (!isAdmin && !isAuthorizedModerator)) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Admin & Sub-Admin Quick Control Popup"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-purple-400/45 bg-[#0d0c15] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-purple-900/50 via-[#131126] to-sky-900/40 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-purple-600/25 border border-purple-400/40 p-2 text-purple-200">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                {isFounderAdmin
                  ? 'Founder Admin Quick Popup'
                  : isCoAdmin
                    ? `${coAdminEntry?.roleLabel || 'Co-Admin'} Quick Popup`
                    : 'Moderator Quick Popup'}
              </h2>
              <p className="text-[11px] text-zinc-300">
                Jump directly into any Admin, Co-Admin, or Sub-Admin tool from anywhere.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenWorkspace && (
              <button
                type="button"
                onClick={() => {
                  onOpenWorkspace();
                  onClose();
                }}
                className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
              >
                HQ Workspace
              </button>
            )}
            {onOpenModerator && (
              <button
                type="button"
                onClick={() => {
                  onOpenModerator();
                  onClose();
                }}
                className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
              >
                Mod Panel
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Admin Popup"
              className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-zinc-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search + Slidable Categories */}
        <div className="border-b border-white/10 bg-[#100f1a] px-4 py-3 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Co-Admin, Season, Rewards, IDP, Mini Games, Users..."
              className="w-full rounded-xl border border-white/15 bg-[#09090d] pl-9 pr-3 py-2 text-xs text-white focus:border-purple-400 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:thin]">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCat(cat)}
                className={`whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                  activeCat === cat
                    ? 'bg-purple-600 text-white'
                    : 'border border-white/10 bg-white/5 text-zinc-300 hover:border-purple-400/40'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Grid of Sub-Admin Controls */}
        <div className="flex-1 overflow-y-auto p-4">
          {!isAdmin ? (
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-6 text-center space-y-3">
              <ShieldCheck className="w-8 h-8 text-emerald-300 mx-auto" />
              <div className="text-sm font-bold text-white">Moderator Access Active</div>
              <p className="text-xs text-zinc-300">
                Use the Moderator Panel or HQ Workspace buttons above to manage your assigned duties.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400">No admin tools match "{search}".</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onOpenAdminTab(item.id);
                    onClose();
                  }}
                  className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition hover:scale-[1.01] cursor-pointer ${
                    item.highlight
                      ? 'border-purple-400/40 bg-purple-500/10 hover:bg-purple-500/20'
                      : 'border-white/10 bg-[#12111d] hover:border-sky-400/40 hover:bg-white/5'
                  }`}
                >
                  <div className="shrink-0">{item.icon}</div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{item.label}</div>
                    <div className="text-[10px] text-zinc-400 truncate">{item.cat}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
