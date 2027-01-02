import React, { useMemo, useState } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { computeCountdown, resolveActiveSeason } from '../lib/seasonUtils';
import { MascotToggle, PixelAnimeMascot } from './PixelAnimeMascot';
import type { AppRoute, EsportsEvent } from '../types';

interface AiMiniModWidgetProps {
  events: EsportsEvent[];
  onNavigate: (route: AppRoute) => void;
}

interface MiniMsg {
  id: string;
  from: 'bot' | 'user';
  text: string;
  action?: { label: string; route: AppRoute };
}

export const AiMiniModWidget: React.FC<AiMiniModWidgetProps> = ({ events, onNavigate }) => {
  const { user, aiMiniModConfig, seasonConfig } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<MiniMsg[]>([]);

  const upcomingMatches = useMemo(
    () => events.filter((e) => e.status === 'open' || e.status === 'live').slice(0, 3),
    [events]
  );

  if (!aiMiniModConfig.enabled || !aiMiniModConfig.supportWidgetEnabled) {
    return null;
  }

  const getInstantAnswer = (raw: string): MiniMsg => {
    const q = raw.toLowerCase();
    const season = resolveActiveSeason(seasonConfig);
    const cd = computeCountdown(season.endDateIso);

    if (/(match|upcoming|open|lobby|tournament|scrim)/i.test(q) && !/register|kaise/.test(q)) {
      const list =
        upcomingMatches.length > 0
          ? upcomingMatches.map((m) => `• ${m.title} (${m.game} · ${m.eventDate})`).join('\n')
          : 'No open matches right now — check back soon!';
      return {
        id: `b_${Date.now()}`,
        from: 'bot',
        text: `Upcoming live/open matches:\n${list}`,
        action: { label: 'Browse Scrims & Events', route: 'scrims' },
      };
    }

    if (/(register|join|slot|team|squad|kaise)/i.test(q)) {
      return {
        id: `b_${Date.now()}`,
        from: 'bot',
        text: 'Registration Steps:\n1. Sign In & verify your email.\n2. Create a 4-player squad in Teams.\n3. Open any Tournament or Scrim and tap "Register Squad".\n4. Approved captains unlock Room ID & Password!',
        action: { label: 'Open Teams Page', route: 'teams' },
      };
    }

    if (/(point|reward|premium|100,?000|season|winter|summer|monsoon|countdown)/i.test(q)) {
      return {
        id: `b_${Date.now()}`,
        from: 'bot',
        text: `${season.emoji} ${season.name}: ${cd.days}d ${cd.hours}h ${cd.minutes}m left (IST)!\nSeason-End Grand Rewards (${seasonConfig.rewardWindowStartIst}–${seasonConfig.rewardWindowEndIst} IST): ${seasonConfig.winnerCountMin}–${seasonConfig.winnerCountMax} eligible players (min ${seasonConfig.minScrimsRequired} scrims) win ${seasonConfig.pointsPerWinner.toLocaleString('en-IN')} Premium Points each — ONLY after Admin approval!`,
        action: { label: 'Check My Eligibility', route: 'profile' },
      };
    }

    if (/(game|quiz|play|tic\s*tac|memory|rps|guess)/i.test(q)) {
      return {
        id: `b_${Date.now()}`,
        from: 'bot',
        text: 'Play 6 free Mini Games (Daily Quiz, Guess Number, RPS, Tic Tac Toe, Memory Match & Daily Challenge) with daily leaderboard & optional Admin-approved points!',
        action: { label: 'Play Mini Games 🎮', route: 'miniGames' },
      };
    }

    if (/(ban|report|abuse|spam|help|support)/i.test(q)) {
      return {
        id: `b_${Date.now()}`,
        from: 'bot',
        text: 'I automatically flag suspicious spam or abusive messages for Admin review. Note: AI Mini Mod NEVER bans players or distributes rewards without Admin permission. For urgent issues, open Support Desk!',
        action: { label: 'Open Support Desk', route: 'support' },
      };
    }

    return {
      id: `b_${Date.now()}`,
      from: 'bot',
      text: 'I am your 24/7 AI Mini Mod! Try asking about: upcoming matches, how to register, Winter Season 100,000 rewards, Mini Games, or Support. For deeper strategy chat, open AI Chat!',
      action: { label: 'Open Full AI Chat', route: 'aiChat' },
    };
  };

  const send = (textOverride?: string) => {
    const clean = (textOverride ?? input).trim();
    if (!clean) return;
    const uMsg: MiniMsg = { id: `u_${Date.now()}`, from: 'user', text: clean };
    const bMsg = getInstantAnswer(clean);
    setMessages((prev) => [...prev.slice(-12), uMsg, bMsg]);
    setInput('');
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="24/7 AI Mini Mod Support"
        aria-label="Open AI Mini Mod"
        className="fixed bottom-16 right-4 z-40 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-[#0d1f1b]/95 pl-1 pr-2.5 py-1 text-[11px] font-bold text-emerald-200 shadow-lg hover:bg-emerald-900/60 cursor-pointer"
      >
        <PixelAnimeMascot size="sm" />
        <span className="hidden sm:inline">AI Mini Mod</span>
      </button>

      {open && (
        <div className="fixed bottom-28 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-emerald-400/40 bg-[#0d121d] shadow-2xl overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-emerald-900/70 to-sky-900/70 px-3 py-2 border-b border-white/10">
            <div className="flex items-center gap-2 text-xs font-bold text-white min-w-0">
              <PixelAnimeMascot size="md" />
              <div className="leading-tight truncate">
                <div>AI Mini Mod</div>
                <div className="text-[10px] font-medium text-emerald-300">24/7 Live Helper</div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <MascotToggle compact />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-zinc-300 hover:text-white cursor-pointer"
                aria-label="Close AI Mini Mod"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="max-h-72 min-h-[200px] overflow-y-auto p-3 space-y-2.5 text-xs">
            <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-2.5 text-emerald-100 leading-relaxed">
              <Sparkles className="w-3 h-3 inline mr-1 text-emerald-300" />
              {user && aiMiniModConfig.autoWelcomeEnabled
                ? aiMiniModConfig.customWelcomeText
                : 'Hi! Ask me about matches, registration, Premium Points, Winter Season rewards, or Mini Games. (No auto-bans or auto-rewards without Admin!)'}
            </div>

            {messages.length === 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {['Upcoming matches', 'How to register?', 'Season rewards', 'Mini Games'].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => send(chip)}
                    className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-200 hover:border-emerald-400/40 cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[88%] rounded-xl px-3 py-2 whitespace-pre-wrap leading-relaxed ${
                    m.from === 'user'
                      ? 'bg-sky-600 text-white'
                      : 'border border-white/10 bg-white/5 text-zinc-100'
                  }`}
                >
                  <div>{m.text}</div>
                  {m.action && (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate(m.action!.route);
                        setOpen(false);
                      }}
                      className="mt-1.5 rounded bg-emerald-500/20 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
                    >
                      {m.action.label} →
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
            className="border-t border-white/10 bg-black/30 p-2 flex gap-1.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask AI Mini Mod..."
              className="flex-1 rounded-lg border border-white/10 bg-[#141a29] px-2.5 py-1.5 text-xs text-white focus:border-emerald-400 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-slate-950 hover:bg-emerald-400 cursor-pointer"
              aria-label="Send message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
