import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, limit, onSnapshot, query, setDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  Clock,
  Crown,
  Gamepad2,
  Gift,
  HelpCircle,
  History,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { maskPublicDisplayName } from '../lib/privacy';
import { getIstDateKey } from '../lib/seasonUtils';
import { clampStr, makeSafeId } from '../lib/validation';
import type { MiniGameKey, MiniGameScoreRecord } from '../types';

const GAME_TABS: { key: MiniGameKey; label: string; emoji: string; desc: string }[] = [
  { key: 'quiz', label: 'Daily Quiz', emoji: '🧠', desc: 'Answer 3 daily esports & gaming trivia questions.' },
  { key: 'guess', label: 'Guess Number', emoji: '🔢', desc: 'Find the secret number (1–50) in 6 tries.' },
  { key: 'rps', label: 'Rock Paper Scissors', emoji: '✊', desc: 'Best of 1 quick clash against the NAMO Bot.' },
  { key: 'ttt', label: 'Tic Tac Toe', emoji: '❌', desc: 'Beat the smart AI bot on a 3×3 grid.' },
  { key: 'memory', label: 'Memory Match', emoji: '🃏', desc: 'Match all 6 esports emoji pairs in few moves.' },
  { key: 'challenge', label: 'Daily Challenge', emoji: '⚡', desc: 'Tap 8 glowing targets as fast as you can.' },
];

const QUIZ_POOL: { q: string; options: string[]; answer: number }[] = [
  { q: 'Which timezone does NAMO ORG use for all season schedules & rewards?', options: ['UTC', 'EST', 'IST (Asia/Kolkata)', 'GMT'], answer: 2 },
  { q: 'On which day are Weekly Scrims exclusively scheduled?', options: ['Friday', 'Saturday', 'Sunday', 'Monday'], answer: 2 },
  { q: 'In a standard Battle Royale squad, how many main players drop in?', options: ['2', '3', '4', '6'], answer: 2 },
  { q: 'How many winners are selected for the Season-End Grand Rewards?', options: ['1–3', '6–10', '15–20', '50'], answer: 1 },
  { q: 'What is the reward per approved winner at the Season-End event?', options: ['10,000 pts', '50,000 pts', '100,000 pts', '25,000 pts'], answer: 2 },
  { q: 'What must every captain have approved before unlocking Room ID & Password?', options: ['Event Registration', 'Global Chat Post', 'Instagram Story', 'Wallpaper Download'], answer: 0 },
  { q: 'Which Free Fire MAX map is famous for Peak and Clock Tower?', options: ['Kalahari', 'Bermuda', 'Purgatory', 'Alpine'], answer: 1 },
  { q: 'In BGMI, what is the maximum players in a Classic lobby?', options: ['50', '64', '100', '120'], answer: 2 },
  { q: 'Who must approve all Season-End winners before Premium Points are credited?', options: ['Any Guest', 'AI Mini Mod', 'Admin', 'World Chat Vote'], answer: 2 },
];

const MEMORY_EMOJIS = ['🏆', '❄️', '🎮', '🔥', '👑', '⚡'];

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getDailyQuizQuestions(dateKey: string) {
  let seed = 0;
  for (let i = 0; i < dateKey.length; i += 1) seed = (seed * 31 + dateKey.charCodeAt(i)) >>> 0;
  const picked: typeof QUIZ_POOL = [];
  const used = new Set<number>();
  while (picked.length < 3) {
    const idx = (seed + picked.length * 4) % QUIZ_POOL.length;
    if (!used.has(idx)) {
      used.add(idx);
      picked.push(QUIZ_POOL[idx]);
    } else {
      seed += 1;
    }
  }
  return picked;
}

function checkTttWinner(board: (string | null)[]): string | null {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];
  for (const [a, b, c] of lines) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  if (board.every(Boolean)) return 'draw';
  return null;
}

function pickBotMove(board: (string | null)[]): number {
  const empties = board.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  // Win if possible
  for (const idx of empties) {
    const copy = [...board];
    copy[idx] = 'O';
    if (checkTttWinner(copy) === 'O') return idx;
  }
  // Block player win
  for (const idx of empties) {
    const copy = [...board];
    copy[idx] = 'X';
    if (checkTttWinner(copy) === 'X') return idx;
  }
  if (board[4] === null) return 4;
  return empties[Math.floor(Math.random() * empties.length)];
}

export const MiniGamesPage: React.FC = () => {
  const { user, profile, miniGamesConfig, openAuthModal } = useAuth();
  const [activeGame, setActiveGame] = useState<MiniGameKey>('quiz');
  const [viewTab, setViewTab] = useState<'play' | 'leaderboard' | 'history'>('play');
  const [scores, setScores] = useState<MiniGameScoreRecord[]>([]);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  const todayIst = getIstDateKey();
  const dailyRewardKey = `namo_mg_daily_login_${user?.uid || 'guest'}_${todayIst}`;
  const [dailyClaimed, setDailyClaimed] = useState(false);

  useEffect(() => {
    try {
      setDailyClaimed(localStorage.getItem(dailyRewardKey) === '1');
    } catch {
      setDailyClaimed(false);
    }
  }, [dailyRewardKey]);

  // Bounded listener for daily leaderboard & history
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'miniGameScores'), limit(60)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MiniGameScoreRecord, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setScores(list);
      },
      (err) => console.warn('MiniGameScores snapshot:', err.message)
    );
    return unsub;
  }, []);

  const myTodayRewardedPlays = useMemo(
    () =>
      user
        ? scores.filter(
            (s) => s.userId === user.uid && s.playDateIst === todayIst && s.pointsEarned > 0
          ).length
        : 0,
    [scores, user, todayIst]
  );

  const myHistory = useMemo(
    () => (user ? scores.filter((s) => s.userId === user.uid).slice(0, 20) : []),
    [scores, user]
  );

  const dailyLeaderboard = useMemo(() => {
    const map = new Map<string, { userId: string; userName: string; totalScore: number; wins: number; points: number }>();
    scores
      .filter((s) => s.playDateIst === todayIst)
      .forEach((s) => {
        const prev = map.get(s.userId) || {
          userId: s.userId,
          userName: s.userName,
          totalScore: 0,
          wins: 0,
          points: 0,
        };
        prev.totalScore += Number(s.score || 0);
        if (s.won) prev.wins += 1;
        prev.points += Number(s.pointsEarned || 0);
        map.set(s.userId, prev);
      });
    return Array.from(map.values()).sort((a, b) => b.totalScore - a.totalScore || b.wins - a.wins).slice(0, 15);
  }, [scores, todayIst]);

  // Anti-cheat session start tracker
  const playStartRef = useRef<number>(Date.now());
  const usedTokensRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    playStartRef.current = Date.now();
  }, [activeGame]);

  const recordGameResult = async (gameKey: MiniGameKey, score: number, won: boolean, minDurationMs = 800) => {
    if (!user) {
      setNotice('Sign in to save your score to the daily leaderboard!');
      return;
    }
    if (!user.emailVerified) {
      setNotice('Verify your email to save scores and qualify for points.');
      return;
    }
    const elapsed = Date.now() - playStartRef.current;
    if (elapsed < minDurationMs) {
      setNotice('Anti-cheat check: please play normally before submitting a score.');
      return;
    }
    const maxPlays = Math.max(1, Number(miniGamesConfig.maxRewardedPlaysPerDay || 6));
    const configuredPts = Math.min(100, Math.max(0, Number(miniGamesConfig.gamePoints?.[gameKey] ?? 20)));
    const pointsEarned =
      won && miniGamesConfig.rewardCreditsEnabled && myTodayRewardedPlays < maxPlays
        ? configuredPts
        : 0;

    const token = makeSafeId(`tok_${gameKey}`);
    if (usedTokensRef.current.has(token)) return;
    usedTokensRef.current.add(token);

    const payload: Omit<MiniGameScoreRecord, 'id'> = {
      userId: user.uid,
      userName: clampStr(maskPublicDisplayName(profile?.displayName || user.displayName, user.email, 'Player'), 80),
      gameKey,
      score: Math.max(0, Math.round(score)),
      won,
      pointsEarned,
      playDateIst: todayIst,
      token,
      createdAt: new Date().toISOString(),
    };

    setSaving(true);
    try {
      await setDoc(doc(db, 'miniGameScores', makeSafeId('mg')), payload);
      setNotice(
        pointsEarned > 0
          ? `Score saved! +${pointsEarned} pts queued for Admin-approved reward credit.`
          : won
            ? `Victory saved to today's IST leaderboard! (${myTodayRewardedPlays}/${maxPlays} daily rewarded plays used)`
            : 'Match recorded on your game history!'
      );
      playStartRef.current = Date.now();
    } catch (err) {
      console.warn('Could not save mini game score:', err);
      setNotice('Could not save score right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDailyLoginBonus = async () => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (!user.emailVerified) {
      setNotice('Please verify your email to claim your daily Mini Games bonus.');
      return;
    }
    if (dailyClaimed) return;
    const pts = Math.min(100, Math.max(1, Number(miniGamesConfig.dailyLoginPoints || 25)));
    try {
      await setDoc(doc(db, 'miniGameScores', `daily_${user.uid}_${todayIst}`), {
        userId: user.uid,
        userName: clampStr(maskPublicDisplayName(profile?.displayName || user.displayName, user.email, 'Player'), 80),
        gameKey: 'challenge',
        score: pts,
        won: true,
        pointsEarned: miniGamesConfig.rewardCreditsEnabled ? pts : 0,
        playDateIst: todayIst,
        token: `daily_${todayIst}_${user.uid.slice(0, 6)}`,
        createdAt: new Date().toISOString(),
      });
      try {
        localStorage.setItem(dailyRewardKey, '1');
      } catch {
        // ignore
      }
      setDailyClaimed(true);
      setNotice(`Daily Login Bonus logged (+${pts} pts queued for Admin verification)!`);
    } catch {
      setNotice('Daily login reward already claimed today (IST).');
      setDailyClaimed(true);
    }
  };

  // --- 1. Daily Quiz ---
  const quizQuestions = useMemo(() => getDailyQuizQuestions(todayIst), [todayIst]);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [quizDone, setQuizDone] = useState(false);

  const answerQuiz = (optIdx: number) => {
    if (quizDone) return;
    const isRight = optIdx === quizQuestions[quizIdx].answer;
    const nextCorrect = quizCorrect + (isRight ? 1 : 0);
    setQuizCorrect(nextCorrect);
    if (quizIdx + 1 >= quizQuestions.length) {
      setQuizDone(true);
      void recordGameResult('quiz', nextCorrect * 100, nextCorrect >= 2, 500);
    } else {
      setQuizIdx(quizIdx + 1);
    }
  };
  const resetQuiz = () => {
    setQuizIdx(0);
    setQuizCorrect(0);
    setQuizDone(false);
    playStartRef.current = Date.now();
  };

  // --- 2. Guess the Number ---
  const [secretNum, setSecretNum] = useState(() => Math.floor(Math.random() * 50) + 1);
  const [guessInput, setGuessInput] = useState('');
  const [guessTries, setGuessTries] = useState<number[]>([]);
  const [guessHint, setGuessHint] = useState('Guess a number between 1 and 50.');
  const [guessStatus, setGuessStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  const submitGuess = (e: React.FormEvent) => {
    e.preventDefault();
    if (guessStatus !== 'playing') return;
    const n = Number(guessInput);
    if (!Number.isInteger(n) || n < 1 || n > 50) {
      setGuessHint('Enter a whole number from 1 to 50.');
      return;
    }
    const tries = [...guessTries, n];
    setGuessTries(tries);
    setGuessInput('');
    if (n === secretNum) {
      const score = Math.max(50, (7 - tries.length) * 60);
      setGuessHint(`Spot on! It was ${secretNum} in ${tries.length} tries.`);
      setGuessStatus('won');
      void recordGameResult('guess', score, true, 500);
    } else if (tries.length >= 6) {
      setGuessHint(`Out of tries! The number was ${secretNum}.`);
      setGuessStatus('lost');
      void recordGameResult('guess', 10, false, 500);
    } else {
      setGuessHint(n < secretNum ? 'Too low! Try higher ↑' : 'Too high! Try lower ↓');
    }
  };
  const resetGuess = () => {
    setSecretNum(Math.floor(Math.random() * 50) + 1);
    setGuessInput('');
    setGuessTries([]);
    setGuessHint('Guess a number between 1 and 50.');
    setGuessStatus('playing');
    playStartRef.current = Date.now();
  };

  // --- 3. Rock Paper Scissors ---
  const [rpsResult, setRpsResult] = useState<{ player: string; bot: string; outcome: string } | null>(null);
  const playRps = (choice: 'rock' | 'paper' | 'scissors') => {
    const opts: ('rock' | 'paper' | 'scissors')[] = ['rock', 'paper', 'scissors'];
    const bot = opts[Math.floor(Math.random() * 3)];
    const won =
      (choice === 'rock' && bot === 'scissors') ||
      (choice === 'paper' && bot === 'rock') ||
      (choice === 'scissors' && bot === 'paper');
    const draw = choice === bot;
    const outcome = draw ? 'Draw!' : won ? 'You Win!' : 'Bot Wins!';
    setRpsResult({ player: choice, bot, outcome });
    void recordGameResult('rps', won ? 100 : draw ? 40 : 10, won, 400);
  };

  // --- 4. Tic Tac Toe ---
  const [tttBoard, setTttBoard] = useState<(string | null)[]>(Array(9).fill(null));
  const [tttWinner, setTttWinner] = useState<string | null>(null);
  const clickTtt = (idx: number) => {
    if (tttBoard[idx] || tttWinner) return;
    const next = [...tttBoard];
    next[idx] = 'X';
    let win = checkTttWinner(next);
    if (!win) {
      const botIdx = pickBotMove(next);
      if (botIdx >= 0) next[botIdx] = 'O';
      win = checkTttWinner(next);
    }
    setTttBoard(next);
    if (win) {
      setTttWinner(win);
      void recordGameResult('ttt', win === 'X' ? 150 : win === 'draw' ? 60 : 15, win === 'X', 500);
    }
  };
  const resetTtt = () => {
    setTttBoard(Array(9).fill(null));
    setTttWinner(null);
    playStartRef.current = Date.now();
  };

  // --- 5. Memory Match ---
  const [cards, setCards] = useState<{ id: number; emoji: string; flipped: boolean; matched: boolean }[]>(() =>
    shuffleArray([...MEMORY_EMOJIS, ...MEMORY_EMOJIS]).map((emoji, id) => ({
      id,
      emoji,
      flipped: false,
      matched: false,
    }))
  );
  const [flippedIds, setFlippedIds] = useState<number[]>([]);
  const [memMoves, setMemMoves] = useState(0);
  const [memWon, setMemWon] = useState(false);

  const flipCard = (id: number) => {
    if (memWon || flippedIds.length === 2) return;
    const card = cards.find((c) => c.id === id);
    if (!card || card.flipped || card.matched) return;
    const nextCards = cards.map((c) => (c.id === id ? { ...c, flipped: true } : c));
    const nextFlipped = [...flippedIds, id];
    setCards(nextCards);
    setFlippedIds(nextFlipped);

    if (nextFlipped.length === 2) {
      const nextMoves = memMoves + 1;
      setMemMoves(nextMoves);
      const [a, b] = nextFlipped.map((fid) => nextCards.find((c) => c.id === fid)!);
      if (a.emoji === b.emoji) {
        const matchedCards = nextCards.map((c) =>
          c.id === a.id || c.id === b.id ? { ...c, matched: true } : c
        );
        setCards(matchedCards);
        setFlippedIds([]);
        if (matchedCards.every((c) => c.matched)) {
          setMemWon(true);
          const score = Math.max(80, 320 - nextMoves * 12);
          void recordGameResult('memory', score, true, 1200);
        }
      } else {
        window.setTimeout(() => {
          setCards((prev) =>
            prev.map((c) => (c.id === a.id || c.id === b.id ? { ...c, flipped: false } : c))
          );
          setFlippedIds([]);
        }, 650);
      }
    }
  };
  const resetMemory = () => {
    setCards(
      shuffleArray([...MEMORY_EMOJIS, ...MEMORY_EMOJIS]).map((emoji, id) => ({
        id,
        emoji,
        flipped: false,
        matched: false,
      }))
    );
    setFlippedIds([]);
    setMemMoves(0);
    setMemWon(false);
    playStartRef.current = Date.now();
  };

  // --- 6. Daily Challenge (Target Tapper) ---
  const [chActive, setChActive] = useState(false);
  const [chHits, setChHits] = useState(0);
  const [chPos, setChPos] = useState({ x: 50, y: 50 });
  const [chStartMs, setChStartMs] = useState(0);
  const [chElapsed, setChElapsed] = useState<number | null>(null);

  const startChallenge = () => {
    setChHits(0);
    setChElapsed(null);
    setChActive(true);
    setChStartMs(Date.now());
    playStartRef.current = Date.now();
    setChPos({ x: 15 + Math.random() * 70, y: 15 + Math.random() * 70 });
  };
  const hitTarget = () => {
    if (!chActive) return;
    const nextHits = chHits + 1;
    setChHits(nextHits);
    if (nextHits >= 8) {
      const ms = Date.now() - chStartMs;
      setChActive(false);
      setChElapsed(ms);
      const score = Math.max(60, Math.round(600000 / Math.max(1500, ms)));
      void recordGameResult('challenge', score, true, 1200);
    } else {
      setChPos({ x: 12 + Math.random() * 76, y: 12 + Math.random() * 76 });
    }
  };

  if (!miniGamesConfig.enabled) {
    return (
      <div className="rounded-2xl border border-amber-500/35 bg-[#100f17] p-10 text-center space-y-3">
        <Gamepad2 className="w-10 h-10 text-amber-400 mx-auto" />
        <h1 className="text-xl font-bold text-white">Mini Games Paused</h1>
        <p className="text-sm text-zinc-400">Admin has temporarily paused the Mini Games arena. Check back soon!</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="rounded-2xl border border-purple-500/35 bg-gradient-to-br from-[#141026] via-[#0f172a] to-[#1a1020] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-md border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
            <Gamepad2 className="w-3.5 h-3.5" /> Free Mini Games Arena · IST {todayIst}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Play, Compete & Climb Daily Rankings</h1>
          <p className="text-xs sm:text-sm text-zinc-300 max-w-2xl">
            6 free mobile-friendly games with anti-cheat validation. Daily rewarded plays:{' '}
            <strong className="text-amber-300">
              {myTodayRewardedPlays}/{miniGamesConfig.maxRewardedPlaysPerDay}
            </strong>{' '}
            (Admin verifies & credits Premium Points).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={dailyClaimed}
            onClick={handleDailyLoginBonus}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition cursor-pointer ${
              dailyClaimed
                ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 cursor-default'
                : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
            }`}
          >
            {dailyClaimed ? <CheckCircle2 className="w-4 h-4" /> : <Gift className="w-4 h-4" />}
            {dailyClaimed
              ? 'Daily Bonus Claimed ✓'
              : `Daily Login +${miniGamesConfig.dailyLoginPoints} pts`}
          </button>
          {!user && (
            <button
              type="button"
              onClick={openAuthModal}
              className="rounded-xl bg-purple-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-purple-500 cursor-pointer"
            >
              Sign In to Save Scores
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-100 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice('')} className="text-sky-300 hover:text-white cursor-pointer">
            ×
          </button>
        </div>
      )}

      {/* View Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'play' as const, label: 'Play Games', icon: <Gamepad2 className="w-3.5 h-3.5" /> },
          { id: 'leaderboard' as const, label: `Daily Leaderboard (${dailyLeaderboard.length})`, icon: <Trophy className="w-3.5 h-3.5" /> },
          { id: 'history' as const, label: `My History (${myHistory.length})`, icon: <History className="w-3.5 h-3.5" /> },
        ].map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setViewTab(v.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
              viewTab === v.id
                ? 'bg-purple-600 text-white'
                : 'border border-white/10 bg-[#100f17] text-zinc-300 hover:border-purple-400/40'
            }`}
          >
            {v.icon}
            {v.label}
          </button>
        ))}
      </div>

      {viewTab === 'play' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Game Selector */}
          <div className="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 gap-2">
            {GAME_TABS.map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() => setActiveGame(g.key)}
                className={`rounded-xl border p-3.5 text-left transition cursor-pointer ${
                  activeGame === g.key
                    ? 'border-sky-400/60 bg-sky-500/15'
                    : 'border-white/10 bg-[#100f17] hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white">
                    <span className="mr-1.5">{g.emoji}</span>
                    {g.label}
                  </span>
                  <span className="text-[10px] font-bold text-amber-300">
                    +{miniGamesConfig.gamePoints?.[g.key] ?? 20} pts
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400 line-clamp-2">{g.desc}</p>
              </button>
            ))}
          </div>

          {/* Active Game Arena */}
          <div className="lg:col-span-8 rounded-2xl border border-white/10 bg-[#100f17] p-5 sm:p-6 min-h-[340px] flex flex-col justify-between">
            {saving && (
              <div className="mb-3 text-[11px] text-sky-300 inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> Saving verified score...
              </div>
            )}

            {activeGame === 'quiz' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-extrabold text-white inline-flex items-center gap-2">
                    <HelpCircle className="w-5 h-5 text-sky-400" /> Daily Quiz ({todayIst})
                  </h2>
                  <button type="button" onClick={resetQuiz} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-xs text-zinc-300 hover:text-white cursor-pointer">
                    <RotateCcw className="w-3.5 h-3.5" /> Restart
                  </button>
                </div>
                {quizDone ? (
                  <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-6 text-center space-y-2">
                    <Crown className="w-8 h-8 text-amber-300 mx-auto" />
                    <div className="text-xl font-black text-white">
                      You scored {quizCorrect} / {quizQuestions.length}!
                    </div>
                    <p className="text-xs text-zinc-300">
                      {quizCorrect >= 2 ? 'Awesome esports knowledge! Victory logged.' : 'Nice try! Replay to sharpen your knowledge.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="text-xs font-bold uppercase text-purple-300">
                      Question {quizIdx + 1} of {quizQuestions.length}
                    </div>
                    <p className="text-base font-bold text-white leading-snug">{quizQuestions[quizIdx].q}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                      {quizQuestions[quizIdx].options.map((opt, idx) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => answerQuiz(idx)}
                          className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-left text-xs font-semibold text-white hover:border-sky-400/60 hover:bg-sky-500/15 cursor-pointer"
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeGame === 'guess' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-extrabold text-white">🔢 Guess the Number (1–50)</h2>
                  <button type="button" onClick={resetGuess} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-xs text-zinc-300 cursor-pointer">
                    <RotateCcw className="w-3.5 h-3.5" /> New Number
                  </button>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 p-4 text-sm text-sky-200 font-semibold">
                  {guessHint}
                </div>
                <form onSubmit={submitGuess} className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={guessInput}
                    onChange={(e) => setGuessInput(e.target.value)}
                    disabled={guessStatus !== 'playing'}
                    placeholder="Enter 1–50"
                    className="flex-1 rounded-xl border border-white/15 bg-[#09090d] px-4 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={guessStatus !== 'playing'}
                    className="rounded-xl bg-sky-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-40 cursor-pointer"
                  >
                    Guess
                  </button>
                </form>
                <div className="text-xs text-zinc-400">
                  Tries ({guessTries.length}/6): {guessTries.length > 0 ? guessTries.join(', ') : 'None yet'}
                </div>
              </div>
            )}

            {activeGame === 'rps' && (
              <div className="space-y-5 text-center">
                <h2 className="text-lg font-extrabold text-white">✊ Rock Paper Scissors</h2>
                <p className="text-xs text-zinc-400">Pick your move to challenge the NAMO Bot.</p>
                <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
                  {[
                    { id: 'rock' as const, emoji: '✊', label: 'Rock' },
                    { id: 'paper' as const, emoji: '✋', label: 'Paper' },
                    { id: 'scissors' as const, emoji: '✌️', label: 'Scissors' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => playRps(m.id)}
                      className="rounded-2xl border border-white/15 bg-white/5 p-5 hover:border-purple-400/60 hover:bg-purple-500/15 cursor-pointer"
                    >
                      <div className="text-3xl">{m.emoji}</div>
                      <div className="mt-1.5 text-xs font-bold text-white">{m.label}</div>
                    </button>
                  ))}
                </div>
                {rpsResult && (
                  <div className="rounded-xl border border-purple-400/30 bg-purple-500/10 p-4 text-sm font-bold text-white">
                    You: {rpsResult.player.toUpperCase()} vs Bot: {rpsResult.bot.toUpperCase()} —{' '}
                    <span className="text-amber-300">{rpsResult.outcome}</span>
                  </div>
                )}
              </div>
            )}

            {activeGame === 'ttt' && (
              <div className="space-y-4 text-center">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-extrabold text-white">❌ Tic Tac Toe (You = X)</h2>
                  <button type="button" onClick={resetTtt} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-xs text-zinc-300 cursor-pointer">
                    <RotateCcw className="w-3.5 h-3.5" /> Reset
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 max-w-[240px] mx-auto">
                  {tttBoard.map((cell, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => clickTtt(i)}
                      className="aspect-square rounded-xl border border-white/15 bg-black/40 text-2xl font-black text-white hover:border-sky-400/50 cursor-pointer"
                    >
                      {cell === 'X' ? <span className="text-sky-300">X</span> : cell === 'O' ? <span className="text-rose-400">O</span> : ''}
                    </button>
                  ))}
                </div>
                {tttWinner && (
                  <div className="text-sm font-extrabold text-amber-300">
                    {tttWinner === 'draw' ? 'It is a Draw!' : tttWinner === 'X' ? 'You Beat the Bot! 🏆' : 'Bot Won! Try Again.'}
                  </div>
                )}
              </div>
            )}

            {activeGame === 'memory' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-extrabold text-white">🃏 Memory Match · Moves: {memMoves}</h2>
                  <button type="button" onClick={resetMemory} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-xs text-zinc-300 cursor-pointer">
                    <RotateCcw className="w-3.5 h-3.5" /> Shuffle
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2.5 max-w-md mx-auto">
                  {cards.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => flipCard(c.id)}
                      className={`aspect-square rounded-xl border text-2xl font-bold transition cursor-pointer ${
                        c.matched
                          ? 'border-emerald-400/50 bg-emerald-500/20'
                          : c.flipped
                            ? 'border-sky-400/50 bg-sky-500/20'
                            : 'border-white/15 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      {c.flipped || c.matched ? c.emoji : '❓'}
                    </button>
                  ))}
                </div>
                {memWon && (
                  <div className="text-center text-sm font-bold text-emerald-300">
                    <Sparkles className="w-4 h-4 inline mr-1" /> All pairs matched in {memMoves} moves!
                  </div>
                )}
              </div>
            )}

            {activeGame === 'challenge' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-extrabold text-white inline-flex items-center gap-2">
                    <Target className="w-5 h-5 text-rose-400" /> Daily Challenge ({chHits}/8 hits)
                  </h2>
                  <button
                    type="button"
                    onClick={startChallenge}
                    className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-400 cursor-pointer"
                  >
                    {chActive ? 'Restart' : 'Start Run'}
                  </button>
                </div>
                <div className="relative h-60 w-full rounded-2xl border border-white/15 bg-[#070910] overflow-hidden">
                  {chActive ? (
                    <button
                      type="button"
                      onClick={hitTarget}
                      style={{ left: `${chPos.x}%`, top: `${chPos.y}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-gradient-to-br from-rose-500 to-amber-400 text-xs font-black text-slate-950 shadow-lg hover:scale-110 transition-transform cursor-pointer"
                    >
                      TAP
                    </button>
                  ) : (
                    <div className="flex h-full items-center justify-center text-center p-4">
                      <div className="space-y-2">
                        <div className="text-sm font-bold text-white">
                          {chElapsed ? `Cleared in ${(chElapsed / 1000).toFixed(2)}s! ⚡` : 'Tap Start Run and hit 8 targets as fast as you can.'}
                        </div>
                        <p className="text-xs text-zinc-400">Great reflex warmup before Scrims & Custom Rooms!</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="mt-5 pt-3 border-t border-white/10 text-[11px] text-zinc-400 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Anti-cheat duration & token protection active
              </span>
              <span>All points are reviewed & credited by Admin</span>
            </div>
          </div>
        </div>
      )}

      {viewTab === 'leaderboard' && (
        <div className="rounded-2xl border border-white/10 bg-[#100f17] overflow-hidden">
          <div className="border-b border-white/10 px-5 py-3.5 flex items-center justify-between">
            <h2 className="text-sm font-bold text-white inline-flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" /> Daily Mini Games Leaderboard ({todayIst} IST)
            </h2>
          </div>
          {dailyLeaderboard.length === 0 ? (
            <p className="p-8 text-center text-xs text-zinc-400">No scores recorded yet today. Be #1!</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/5 text-zinc-400">
                  <tr>
                    <th className="px-4 py-2.5">#</th>
                    <th className="px-4 py-2.5">Player</th>
                    <th className="px-4 py-2.5">Score</th>
                    <th className="px-4 py-2.5">Wins</th>
                    <th className="px-4 py-2.5">Points Queued</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {dailyLeaderboard.map((row, idx) => (
                    <tr key={row.userId} className="hover:bg-white/5">
                      <td className="px-4 py-2.5 font-mono font-bold text-amber-300">#{idx + 1}</td>
                      <td className="px-4 py-2.5 font-semibold text-white">{maskPublicDisplayName(row.userName)}</td>
                      <td className="px-4 py-2.5 font-mono text-sky-300">{row.totalScore}</td>
                      <td className="px-4 py-2.5 text-zinc-300">{row.wins}</td>
                      <td className="px-4 py-2.5 font-mono text-emerald-300">{row.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {viewTab === 'history' && (
        <div className="rounded-2xl border border-white/10 bg-[#100f17] overflow-hidden">
          <div className="border-b border-white/10 px-5 py-3.5 text-sm font-bold text-white">My Recent Game History</div>
          {!user ? (
            <p className="p-8 text-center text-xs text-zinc-400">Sign in to view your game history.</p>
          ) : myHistory.length === 0 ? (
            <p className="p-8 text-center text-xs text-zinc-400">Play a mini game to see your history here.</p>
          ) : (
            <div className="divide-y divide-white/5">
              {myHistory.map((h) => (
                <div key={h.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-white uppercase">{h.gameKey}</span>
                    <span className="ml-2 text-zinc-400">{h.playDateIst}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sky-300">Score: {h.score}</span>
                    <span className={h.won ? 'text-emerald-300 font-bold' : 'text-zinc-400'}>
                      {h.won ? 'WIN' : 'PLAYED'}
                    </span>
                    {h.pointsEarned > 0 && (
                      <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                        +{h.pointsEarned} pts
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
