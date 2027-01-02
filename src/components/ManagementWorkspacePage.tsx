import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { BarChart3, CheckSquare, Hash, Lock, Send, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { clampStr, formatDateTime, makeSafeId } from '../lib/validation';
import type { WorkspaceMessage, WorkspacePoll, WorkspaceTask } from '../types';

export const ManagementWorkspacePage: React.FC = () => {
  const { user, profile, isAdmin, isFounderAdmin, isAuthorizedModerator } = useAuth();
  const canAccess = isAdmin || isAuthorizedModerator;

  const [channel, setChannel] = useState<WorkspaceMessage['channel']>('general');
  const [messages, setMessages] = useState<WorkspaceMessage[]>([]);
  const [polls, setPolls] = useState<WorkspacePoll[]>([]);
  const [tasks, setTasks] = useState<WorkspaceTask[]>([]);

  const [msgText, setMsgText] = useState('');
  const [pollQ, setPollQ] = useState('');
  const [pollOpts, setPollOpts] = useState('Option A, Option B');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskPrio, setTaskPrio] = useState<WorkspaceTask['priority']>('medium');

  useEffect(() => {
    if (!canAccess) return;
    const u1 = onSnapshot(
      query(collection(db, 'workspaceMessages'), orderBy('createdAt', 'desc'), limit(60)),
      (snap) => setMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkspaceMessage, 'id'>) })).reverse()),
      () => undefined
    );
    const u2 = onSnapshot(
      query(collection(db, 'workspacePolls'), orderBy('createdAt', 'desc'), limit(20)),
      (snap) => setPolls(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkspacePoll, 'id'>) }))),
      () => undefined
    );
    const u3 = onSnapshot(
      query(collection(db, 'workspaceTasks'), orderBy('createdAt', 'desc'), limit(40)),
      (snap) => setTasks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkspaceTask, 'id'>) }))),
      () => undefined
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, [canAccess]);

  if (!canAccess || !user) {
    return (
      <div className="mx-auto my-12 max-w-lg rounded-2xl border border-red-500/35 bg-red-500/10 p-8 text-center">
        <Lock className="mx-auto h-8 w-8 text-red-400" />
        <h2 className="mt-3 text-lg font-bold text-white">Private Management Workspace</h2>
        <p className="mt-2 text-xs text-zinc-300">
          Strictly restricted to Founder, Admins, Co-Admins, and Authorized Moderators.
        </p>
      </div>
    );
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    const id = makeSafeId('wmsg');
    await setDoc(doc(db, 'workspaceMessages', id), {
      channel,
      senderUid: user.uid,
      senderName: profile?.displayName || user.displayName || 'Staff',
      senderRole: isFounderAdmin ? 'Founder' : isAdmin ? 'Admin' : 'Moderator',
      text: clampStr(msgText, 1000),
      createdAt: new Date().toISOString(),
    });
    setMsgText('');
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pollQ.trim()) return;
    const options = pollOpts
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6)
      .map((label, idx) => ({ id: `opt_${idx}`, label, votes: [] as string[] }));
    if (options.length < 2) return;
    const now = new Date().toISOString();
    await setDoc(doc(db, 'workspacePolls', makeSafeId('wpoll')), {
      question: clampStr(pollQ, 200),
      options,
      createdBy: user.email || 'Admin',
      closed: false,
      createdAt: now,
      updatedAt: now,
    });
    setPollQ('');
  };

  const handleVote = async (poll: WorkspacePoll, optId: string) => {
    const nextOptions = poll.options.map((o) => {
      const cleaned = o.votes.filter((uid) => uid !== user.uid);
      return o.id === optId ? { ...o, votes: [...cleaned, user.uid] } : { ...o, votes: cleaned };
    });
    await updateDoc(doc(db, 'workspacePolls', poll.id), {
      options: nextOptions,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const now = new Date().toISOString();
    await setDoc(doc(db, 'workspaceTasks', makeSafeId('wtask')), {
      title: clampStr(taskTitle, 140),
      assigneeName: clampStr(taskAssignee || 'Mod Team', 80),
      priority: taskPrio,
      status: 'todo',
      createdBy: user.email || 'Admin',
      createdAt: now,
      updatedAt: now,
    });
    setTaskTitle('');
    setTaskAssignee('');
  };

  const visibleMsgs = messages.filter((m) => m.channel === channel);

  return (
    <div className="pb-16 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Lock className="w-5 h-5 text-purple-300" /> Private Management HQ
          </h1>
          <p className="text-xs text-zinc-400">Team channels, private polls, daily planning &amp; task allocation for staff only.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Internal Channels & Chat */}
        <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#100f17] p-4 space-y-3">
          <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-3">
            {(['general', 'planning', 'events', 'urgent'] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setChannel(ch)}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                  channel === ch ? 'bg-purple-600 text-white' : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                }`}
              >
                <Hash className="w-3 h-3" /> {ch}
              </button>
            ))}
          </div>

          <div className="h-80 overflow-y-auto space-y-2 pr-1">
            {visibleMsgs.length === 0 ? (
              <p className="py-12 text-center text-xs text-zinc-500">No messages in #{channel} yet.</p>
            ) : (
              visibleMsgs.map((m) => (
                <div key={m.id} className="rounded-lg border border-white/5 bg-[#0a0910] p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">{m.senderName}</span>
                      <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] text-purple-200">{m.senderRole}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-zinc-500">{formatDateTime(m.createdAt)}</span>
                      {(isAdmin || m.senderUid === user.uid) && (
                        <button type="button" onClick={() => void deleteDoc(doc(db, 'workspaceMessages', m.id))} className="text-red-400 hover:text-red-300 cursor-pointer">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-zinc-200 whitespace-pre-wrap">{m.text}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSend} className="flex gap-2">
            <input
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder={`Message #${channel}...`}
              className="flex-1 rounded-lg border border-white/15 bg-[#0a0910] px-3 py-2 text-xs text-white"
            />
            <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer">
              <Send className="w-3.5 h-3.5" /> Send
            </button>
          </form>
        </div>

        {/* Polls & Tasks */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-white/10 bg-[#100f17] p-4 space-y-3 text-xs">
            <h2 className="text-sm font-bold text-white flex items-center gap-2"><BarChart3 className="w-4 h-4 text-cyan-300" /> Private Team Polls</h2>
            <form onSubmit={handleCreatePoll} className="space-y-2">
              <input value={pollQ} onChange={(e) => setPollQ(e.target.value)} placeholder="Ask the team a question..." className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-1.5 text-white" />
              <input value={pollOpts} onChange={(e) => setPollOpts(e.target.value)} placeholder="Options separated by comma" className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-1.5 text-white" />
              <button type="submit" className="rounded-lg bg-cyan-600 px-3 py-1.5 font-semibold text-white cursor-pointer">Create Poll</button>
            </form>
            <div className="space-y-2.5 max-h-56 overflow-y-auto">
              {polls.map((p) => (
                <div key={p.id} className="rounded-lg border border-white/10 bg-[#0a0910] p-3 space-y-1.5">
                  <div className="font-semibold text-white">{p.question}</div>
                  {p.options.map((o) => {
                    const voted = o.votes.includes(user.uid);
                    return (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => void handleVote(p, o.id)}
                        className={`flex w-full items-center justify-between rounded px-2.5 py-1 text-[11px] cursor-pointer ${
                          voted ? 'bg-purple-600/30 border border-purple-400/50 text-white' : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                        }`}
                      >
                        <span>{o.label}</span>
                        <span className="font-mono">{o.votes.length}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#100f17] p-4 space-y-3 text-xs">
            <h2 className="text-sm font-bold text-white flex items-center gap-2"><CheckSquare className="w-4 h-4 text-emerald-300" /> Work Allocation &amp; Tasks</h2>
            <form onSubmit={handleAddTask} className="space-y-2">
              <input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Task title (e.g. Confirm Sunday lobby)" className="w-full rounded-lg border border-white/15 bg-[#0a0910] px-3 py-1.5 text-white" />
              <div className="flex gap-2">
                <input value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)} placeholder="Assignee name" className="flex-1 rounded-lg border border-white/15 bg-[#0a0910] px-3 py-1.5 text-white" />
                <select value={taskPrio} onChange={(e) => setTaskPrio(e.target.value as WorkspaceTask['priority'])} className="rounded-lg border border-white/15 bg-[#0a0910] px-2 py-1.5 text-white">
                  <option value="low">Low</option><option value="medium">Med</option><option value="high">High</option>
                </select>
              </div>
              <button type="submit" className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white cursor-pointer">Assign Task</button>
            </form>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {tasks.map((tk) => (
                <div key={tk.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0a0910] p-2.5">
                  <div>
                    <div className="font-semibold text-white">{tk.title}</div>
                    <div className="text-[10px] text-zinc-400">Assignee: {tk.assigneeName} · Priority: {tk.priority}</div>
                  </div>
                  <select
                    value={tk.status}
                    onChange={(e) => void updateDoc(doc(db, 'workspaceTasks', tk.id), { status: e.target.value, updatedAt: new Date().toISOString() })}
                    className="rounded border border-white/15 bg-[#12101d] px-2 py-1 text-[10px] text-white"
                  >
                    <option value="todo">To Do</option>
                    <option value="in_progress">Doing</option>
                    <option value="done">Done</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
