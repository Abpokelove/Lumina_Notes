import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpenCheck,
  Bot,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  HelpCircle,
  Loader2,
  Send,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { formatBytes } from '../utils/themes';

const MODES = [
  { id: 'answer', label: 'Ask Question' },
  { id: 'summary', label: 'Summarize' },
  { id: 'quiz', label: 'Study Quiz' },
];

const QUICK_PROMPTS = [
  {
    text: 'Summarize the main concepts in my uploaded document.',
    mode: 'summary',
  },
  {
    text: 'Generate a quick 3-question study quiz from my materials.',
    mode: 'quiz',
  },
  {
    text: 'List the key definitions and frameworks covered.',
    mode: 'summary',
  },
];

export default function RagChatbot({
  documents,
  messages,
  onUploadDocument,
  onDeleteDocument,
  onAskRag,
  onClearMessages,
  onPasteToNotes,
}) {
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [includeNotes, setIncludeNotes] = useState(true);
  const [mode, setMode] = useState('answer');
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [expandedRef, setExpandedRef] = useState(null);

  const fileInputRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, asking]);

  const handleFiles = async (fileList) => {
    const file = fileList?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await onUploadDocument(file);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const toggleDocScope = (id) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!question.trim() || asking) return;
    const q = question.trim();
    setQuestion('');
    setAsking(true);
    try {
      await onAskRag({
        question: q,
        documentIds: selectedDocIds,
        includeNotes,
        mode,
      });
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Study Document Library */}
      <motion.section
        initial={{ opacity: 0, x: -14 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.36 }}
        className="glass-panel flex flex-col justify-between rounded-3xl p-5 lg:col-span-4"
      >
        <div>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-2xl font-semibold text-[#19232D]">
                Study Library
              </h2>
              <p className="text-sm text-[#54626F]">
                Upload lecture PDFs, guides, or text notes
              </p>
            </div>
            <span className="rounded-full bg-[#E5F6EE] px-3 py-1 font-mono text-xs font-semibold text-[#175B4B]">
              {documents.length} files
            </span>
          </div>

          {/* Drag & Drop Upload Box */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`mt-4 cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition ${
              dragOver
                ? 'border-[#1E6B5E] bg-[#E5F6EE]/75 scale-[1.01]'
                : 'border-[#B6C6D6] bg-white/55 hover:border-[#1E6B5E]/65 hover:bg-white/75'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md,.csv,.json"
              onChange={(e) => handleFiles(e.target.files)}
              className="hidden"
            />
            {uploading ? (
              <div className="flex flex-col items-center gap-2 py-2">
                <Loader2 className="h-7 w-7 animate-spin text-[#1E6B5E]" />
                <span className="text-sm font-semibold text-[#1E6B5E]">
                  Reading document (running OCR if needed)...
                </span>
              </div>
            ) : (
              <>
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E5F6EE] text-[#1E6B5E]">
                  <UploadCloud className="h-6 w-6" />
                </div>
                <p className="mt-2.5 text-sm font-semibold text-[#19232D]">
                  Drop PDF, TXT, or Markdown here
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Supports text & slide PDFs (max 15 MB)
                </p>
              </>
            )}
          </div>

          {/* Include Notes Toggle */}
          <label className="mt-4 flex cursor-pointer items-center justify-between rounded-2xl border border-white/80 bg-white/65 px-3.5 py-2.5">
            <span className="text-sm font-medium text-[#24313D]">
              Also search my Study Notes
            </span>
            <input
              type="checkbox"
              checked={includeNotes}
              onChange={(e) => setIncludeNotes(e.target.checked)}
              className="h-4 w-4 accent-[#1E6B5E]"
            />
          </label>

          {/* Study Documents List */}
          <div className="mt-4 max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              <span>Your Materials</span>
              {selectedDocIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedDocIds([])}
                  className="text-[#1E6B5E] hover:underline"
                >
                  Use All ({documents.length})
                </button>
              )}
            </div>

            {documents.map((doc) => {
              const checked = selectedDocIds.includes(doc._id);
              return (
                <motion.div
                  key={doc._id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`group rounded-2xl border p-3 transition ${
                    checked
                      ? 'border-[#1E6B5E] bg-[#E5F6EE]/70'
                      : 'border-white/80 bg-white/65 hover:bg-white/85'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDocScope(doc._id)}
                        className="mt-1 h-4 w-4 shrink-0 accent-[#1E6B5E]"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <FileText className="h-4 w-4 shrink-0 text-[#1E6B5E]" />
                          <span className="truncate text-sm font-semibold text-[#19232D]">
                            {doc.title}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-[#54626F]">
                          <span className="uppercase">{doc.fileType}</span>
                          <span>• {doc.totalWords?.toLocaleString() || 0} words</span>
                          <span>• {formatBytes(doc.fileSize)}</span>
                        </div>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => onDeleteDocument(doc._id)}
                      title="Remove document"
                      className="rounded-lg p-1 text-[#64748B] opacity-65 transition group-hover:opacity-100 hover:bg-[#FEE8E2] hover:text-[#B54728]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-white/80 bg-white/60 p-3 text-xs text-[#475569]">
          <CheckCircle2 className="mr-1.5 inline h-3.5 w-3.5 text-[#1E6B5E]" />
          {selectedDocIds.length === 0
            ? `Ready across all ${documents.length} document(s)`
            : `Focused on ${selectedDocIds.length} selected document(s)`}
        </div>
      </motion.section>

      {/* Right: Study Assistant Chat Window */}
      <motion.section
        initial={{ opacity: 0, x: 14 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.36 }}
        className="glass-panel flex h-[670px] flex-col overflow-hidden rounded-3xl lg:col-span-8"
      >
        {/* Chat Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/75 bg-white/45 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#1E6B5E] text-white shadow-sm">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[#19232D]">
                Study Assistant
              </h2>
              <p className="text-xs text-[#54626F]">
                Answers grounded directly in your uploaded study materials
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-2xl border border-white/85 bg-white/65 p-1">
              {MODES.map((m) => {
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`relative rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      active ? 'text-white' : 'text-[#475569] hover:text-[#19232D]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="ragModePill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-xl bg-[#1E6B5E]"
                      />
                    )}
                    <span className="relative z-10">{m.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onClearMessages}
              title="Clear conversation"
              className="rounded-xl border border-white/80 bg-white/70 px-3 py-1.5 text-xs font-semibold text-[#64748B] transition hover:bg-white hover:text-[#B54728]"
            >
              Clear
            </button>
          </div>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <motion.div
                key={msg._id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-3xl px-5 py-4 shadow-xs ${
                    isUser
                      ? 'bg-[#1E6B5E] text-white'
                      : 'border border-white/85 bg-white/82 text-[#19232D] backdrop-blur-md'
                  }`}
                >
                  <div className="whitespace-pre-line text-[15px] leading-relaxed">
                    {msg.content}
                  </div>

                  {/* Clean Document Reference Pill (no technical chunk IDs or scores) */}
                  {!isUser && msg.citations && msg.citations.length > 0 && (
                    <div className="mt-3.5 border-t border-black/8 pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium text-[#54626F]">From:</span>
                        {msg.citations.map((cit, idx) => {
                          const key = `${msg._id}-${idx}`;
                          const isOpen = expandedRef === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setExpandedRef(isOpen ? null : key)}
                              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition ${
                                isOpen
                                  ? 'border-[#1E6B5E] bg-[#E5F6EE] text-[#175B4B]'
                                  : 'border-[#D5E0EB] bg-[#F4F7FB] text-[#334155] hover:bg-white'
                              }`}
                            >
                              <BookOpenCheck className="h-3.5 w-3.5 text-[#1E6B5E]" />
                              <span>{cit.docTitle}</span>
                            </button>
                          );
                        })}
                      </div>

                      <AnimatePresence>
                        {msg.citations.map((cit, idx) => {
                          const key = `${msg._id}-${idx}`;
                          if (expandedRef !== key || !cit.snippet) return null;
                          return (
                            <motion.div
                              key={`${key}-excerpt`}
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              className="mt-2.5 overflow-hidden rounded-2xl border border-[#CFE3DA] bg-[#F3FAF7] p-3 text-xs leading-relaxed text-[#243B35]"
                            >
                              {cit.snippet}
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  )}

                  {/* One-click Paste to Notes */}
                  {!isUser && (
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => onPasteToNotes(msg.content)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFE3DA] bg-[#E5F6EE]/85 px-3 py-1.5 text-xs font-semibold text-[#175B4B] transition hover:bg-[#D2F0E2]"
                      >
                        <ClipboardPaste className="h-3.5 w-3.5" />
                        Paste Answer to Notes
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}

          {asking && (
            <div className="flex justify-start">
              <div className="flex items-center gap-2.5 rounded-3xl border border-white/85 bg-white/80 px-4 py-3 text-sm text-[#334155]">
                <Loader2 className="h-4 w-4 animate-spin text-[#1E6B5E]" />
                Reading your study materials...
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Suggested Prompts + Input Bar */}
        <div className="space-y-3 border-t border-white/75 bg-white/50 p-4">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt.text}
                type="button"
                onClick={() => {
                  setQuestion(prompt.text);
                  setMode(prompt.mode);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-white/85 bg-white/75 px-3 py-1 text-xs font-medium text-[#334155] transition hover:bg-white hover:text-[#1E6B5E]"
              >
                <HelpCircle className="h-3 w-3 text-[#1E6B5E]" />
                {prompt.text}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex gap-2.5">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask anything from your uploaded PDFs or study notes..."
              className="glass-input flex-1 rounded-2xl px-4 py-3 text-[15px] text-[#19232D] outline-none"
            />
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              type="submit"
              disabled={asking || !question.trim()}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#1E6B5E] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#175449] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              Ask
            </motion.button>
          </form>
        </div>
      </motion.section>
    </div>
  );
}
