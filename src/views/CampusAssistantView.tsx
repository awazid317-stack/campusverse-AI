import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  FilePlus2,
  Loader2,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  AiStatusReport,
  CampusDocCategory,
  CampusDocument,
  UserProfile,
} from '../types';
import { AiModeBanner } from '../components/AiModeBanner';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  verified?: boolean;
  citations?: Array<{ docId: string; title: string; sourceRef: string }>;
  confidenceNote?: string;
}

interface CampusAssistantViewProps {
  profile: UserProfile;
  isGuest: boolean;
  campusDocs: CampusDocument[];
  aiStatus: AiStatusReport | null;
  onRefreshAi: () => void;
  refreshingAi: boolean;
  onAddDocument: (input: {
    title: string;
    category: CampusDocCategory;
    content: string;
    sourceRef: string;
  }) => Promise<void>;
  onDeleteDocument: (docId: string) => Promise<void>;
}

const CATEGORIES: CampusDocCategory[] = [
  'Facilities',
  'Academics',
  'Events',
  'Student Services',
  'Clubs',
  'Procedures',
];

export function CampusAssistantView({
  profile,
  isGuest,
  campusDocs,
  aiStatus,
  onRefreshAi,
  refreshingAi,
  onAddDocument,
  onDeleteDocument,
}: CampusAssistantViewProps) {
  const [tab, setTab] = useState<'chat' | 'kb'>('chat');
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask about verified college facilities, academic activities, events, student services, clubs, or campus procedures. I answer strictly from uploaded verified records and never fabricate dates, fees, or policies.',
      verified: true,
      confidenceNote: `${campusDocs.length} verified knowledge record${campusDocs.length === 1 ? '' : 's'} currently loaded.`,
    },
  ]);

  // Admin upload form state
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<CampusDocCategory>('Facilities');
  const [docSource, setDocSource] = useState('');
  const [docContent, setDocContent] = useState('');
  const [uploading, setUploading] = useState(false);
  const [kbError, setKbError] = useState<string | null>(null);
  const [kbSuccess, setKbSuccess] = useState<string | null>(null);

  const isAdmin = !isGuest && profile.role === 'admin';

  async function handleAsk(e: FormEvent) {
    e.preventDefault();
    const clean = question.trim();
    if (!clean || sending) return;
    setQuestion('');

    const userMsg: ChatMessage = { id: `u_${Date.now()}`, role: 'user', text: clean };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = await fetch('/api/ai/campus-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: clean,
          documents: campusDocs.map((d) => ({
            id: d.id,
            title: d.title,
            category: d.category,
            content: d.content,
            sourceRef: d.sourceRef,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to query campus assistant.');

      const reply = data.response;
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: reply.answer,
          verified: Boolean(reply.verified),
          citations: Array.isArray(reply.citations) ? reply.citations : [],
          confidenceNote: reply.confidenceNote,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to reach Campus Assistant API.',
          verified: false,
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  async function handleUploadDoc(e: FormEvent) {
    e.preventDefault();
    setKbError(null);
    setKbSuccess(null);
    if (docTitle.trim().length < 2 || docContent.trim().length < 10) {
      setKbError('Provide a document title and at least 10 characters of verified policy or campus content.');
      return;
    }

    setUploading(true);
    try {
      await onAddDocument({
        title: docTitle.trim(),
        category: docCategory,
        content: docContent.trim(),
        sourceRef: docSource.trim() || 'Official Admin Upload',
      });
      setDocTitle('');
      setDocSource('');
      setDocContent('');
      setKbSuccess('Verified document saved to Firestore and immediately active for Campus Assistant grounding.');
    } catch (err) {
      setKbError(err instanceof Error ? err.message : 'Failed to upload document.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6">
      <AiModeBanner
        status={aiStatus}
        onRefresh={onRefreshAi}
        refreshing={refreshingAi}
      />

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold text-white">Campus AI Assistant</h2>
          <p className="text-sm text-slate-400">
            Strictly grounded in verified college documents — unverified questions are transparently declined.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'chat' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Ask Assistant
          </button>
          <button
            type="button"
            onClick={() => setTab('kb')}
            className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'kb' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Knowledge Base ({campusDocs.length})
          </button>
        </div>
      </div>

      {tab === 'chat' ? (
        <div className="glass-panel rounded-2xl overflow-hidden flex flex-col min-h-[520px]">
          <div className="flex-1 p-6 space-y-4 overflow-y-auto max-h-[520px]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
                    m.role === 'user'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-900/90 border border-slate-800 text-slate-200'
                  }`}
                >
                  <p>{m.text}</p>
                  {m.role === 'assistant' && m.id !== 'welcome' && (
                    <div className="pt-2 border-t border-slate-800/80 space-y-1 text-xs">
                      <div className="flex items-center gap-1.5">
                        {m.verified ? (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-300 font-medium">Verified source match</span>
                          </>
                        ) : (
                          <>
                            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                            <span className="text-amber-300 font-medium">Not verified in knowledge base</span>
                          </>
                        )}
                      </div>
                      {m.citations && m.citations.length > 0 && (
                        <div className="text-slate-400">
                          Sources:{' '}
                          {m.citations.map((c) => `${c.title} (${c.sourceRef})`).join(' · ')}
                        </div>
                      )}
                      {m.confidenceNote && (
                        <p className="text-slate-500">{m.confidenceNote}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl px-4 py-3 bg-slate-900/90 border border-slate-800 text-slate-400 text-xs flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Checking verified campus records…
                </div>
              </div>
            )}
          </div>

          <div className="p-4 border-t border-slate-800/80 bg-slate-950/60 space-y-3">
            <div className="flex flex-wrap gap-2">
              {[
                'What are the Central Library study hours?',
                'How can I join the AI & Robotics club?',
                'What is the exact tuition fee for 2027?',
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => setQuestion(prompt)}
                  className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-slate-800 text-slate-300 transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <form onSubmit={handleAsk} className="flex items-center gap-2">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about campus facilities, clubs, procedures, or events…"
                className="flex-1 px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={sending || !question.trim()}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                Ask
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Admin Upload Panel */}
          <form onSubmit={handleUploadDoc} className="xl:col-span-5 glass-panel rounded-2xl p-6 space-y-4">
            <div className="space-y-1">
              <h3 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                <FilePlus2 className="w-4 h-4 text-cyan-400" />
                Admin Document Upload
              </h3>
              <p className="text-xs text-slate-400">
                {isAdmin
                  ? 'Upload official, verified college facts so the assistant cites them accurately.'
                  : 'Read-only view for students. Sign in with the verified administrator account to publish or remove campus records.'}
              </p>
            </div>

            {kbError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                {kbError}
              </div>
            )}
            {kbSuccess && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-200">
                {kbSuccess}
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-400 mb-1">Title</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="e.g. Fall Semester Exam Registration"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-sm text-white disabled:opacity-50 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Category</label>
                <select
                  disabled={!isAdmin}
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as CampusDocCategory)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-sm text-white disabled:opacity-50"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Official Reference</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={docSource}
                  onChange={(e) => setDocSource(e.target.value)}
                  placeholder="Handbook §4.2"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-sm text-white disabled:opacity-50"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Verified Content</label>
              <textarea
                rows={5}
                disabled={!isAdmin}
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                placeholder="Paste official dates, office hours, club info, or policy wording…"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-sm text-white disabled:opacity-50 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={!isAdmin || uploading}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-45"
            >
              {uploading ? 'Publishing…' : 'Publish Verified Record'}
            </button>
          </form>

          {/* Verified Document List */}
          <div className="xl:col-span-7 space-y-3">
            {campusDocs.length === 0 ? (
              <div className="glass-panel rounded-2xl p-10 text-center text-sm text-slate-400">
                No verified campus documents uploaded yet.
              </div>
            ) : (
              campusDocs.map((doc) => (
                <div key={doc.id} className="glass-panel rounded-2xl p-5 space-y-2">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-cyan-300 font-medium">
                        {doc.category} · {doc.sourceRef || 'Admin Upload'}
                      </p>
                      <h4 className="font-display text-base font-semibold text-white mt-0.5 flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-slate-400" />
                        {doc.title}
                      </h4>
                    </div>
                    {isAdmin && !doc.id.startsWith('sample_doc_') && (
                      <button
                        type="button"
                        onClick={() => onDeleteDocument(doc.id)}
                        aria-label={`Delete ${doc.title}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{doc.content}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
