import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  Check,
  ClipboardPaste,
  Copy,
  FolderPlus,
  Layers,
  Pencil,
  Pin,
  Plus,
  RotateCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_COURSES, NOTE_THEMES, formatShortTime } from '../utils/themes';

export default function NotesBoard({
  notes,
  courses,
  recentlyPastedId,
  onCreateNote,
  onUpdateNote,
  onTogglePin,
  onDeleteNote,
  onAddCourse,
  onDeleteCourse,
  onNotify,
}) {
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('All');

  // Available courses = user's saved courses + any subjects used on notes
  const availableCourses = useMemo(() => {
    const merged = [...DEFAULT_COURSES, ...(courses || [])];
    notes.forEach((n) => {
      if (n.subject && !merged.some((c) => c.toLowerCase() === n.subject.toLowerCase())) {
        merged.push(n.subject);
      }
    });
    return Array.from(new Set(merged));
  }, [courses, notes]);

  // Quick Paste Composer State
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [subject, setSubject] = useState('General');
  const [colorTheme, setColorTheme] = useState('butter');
  const [tagsText, setTagsText] = useState('');
  const [pasting, setPasting] = useState(false);

  // Add New Course inline state
  const [addingCourse, setAddingCourse] = useState(false);
  const [newCourseName, setNewCourseName] = useState('');

  // Edit Modal State
  const [editingNote, setEditingNote] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  // Flashcard Study Mode
  const [studyMode, setStudyMode] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const filteredNotes = useMemo(() => {
    return notes.filter((n) => {
      if (subjectFilter !== 'All' && n.subject !== subjectFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        (n.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [notes, subjectFilter, search]);

  // Global Ctrl+V Paste-to-Board shortcut when not focused in an input/textarea
  useEffect(() => {
    const onGlobalPaste = async (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (!text) return;
      e.preventDefault();
      const firstLine = text.split('\n')[0].slice(0, 48);
      await onCreateNote({
        title: firstLine.length > 4 ? firstLine : 'Pasted Study Snippet',
        content: text,
        subject: subjectFilter !== 'All' ? subjectFilter : subject,
        colorTheme,
        pasteOrigin: 'clipboard',
        tags: ['Pasted'],
      });
    };
    window.addEventListener('paste', onGlobalPaste);
    return () => window.removeEventListener('paste', onGlobalPaste);
  }, [onCreateNote, subjectFilter, subject, colorTheme]);

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        onNotify('Clipboard is empty — copy any lecture text first!', 'error');
        return;
      }
      const clean = text.trim();
      const firstLine = clean.split('\n')[0].slice(0, 48);
      setPasting(true);
      await onCreateNote({
        title: firstLine || 'Pasted Study Snippet',
        content: clean,
        subject: subjectFilter !== 'All' ? subjectFilter : subject,
        colorTheme,
        pasteOrigin: 'clipboard',
        tags: ['Clipped'],
      });
    } catch {
      onNotify(
        'Clipboard permission denied — paste directly into the note box or press Ctrl+V.',
        'error'
      );
    } finally {
      setPasting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim()) return;
    setPasting(true);
    try {
      await onCreateNote({
        title: title.trim() || content.trim().split('\n')[0].slice(0, 42) || 'Study Note',
        content: content.trim(),
        subject: subject.trim() || 'General',
        colorTheme,
        pasteOrigin: 'manual',
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setTitle('');
      setContent('');
      setTagsText('');
    } finally {
      setPasting(false);
    }
  };

  const handleCreateCourse = async () => {
    const trimmed = newCourseName.trim();
    if (!trimmed) return;
    await onAddCourse(trimmed);
    setSubject(trimmed);
    setNewCourseName('');
    setAddingCourse(false);
  };

  const handleCopy = async (note) => {
    try {
      await navigator.clipboard.writeText(`${note.title}\n\n${note.content}`);
      setCopiedId(note._id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingNote) return;
    await onUpdateNote(editingNote._id, {
      title: editingNote.title,
      content: editingNote.content,
      subject: editingNote.subject,
      colorTheme: editingNote.colorTheme,
      tags: editingNote.tags,
    });
    setEditingNote(null);
  };

  const currentFlashcard = filteredNotes[cardIndex % Math.max(1, filteredNotes.length)];

  return (
    <div className="space-y-6">
      {/* Quick Paste & Sticky Composer */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="glass-panel rounded-3xl p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#1E6B5E] text-white shadow-sm">
              <ClipboardPaste className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[#19232D]">
                Pin & Paste Study Note
              </h2>
              <p className="text-sm text-[#54626F]">
                Write a note below, click <strong>Paste Clipboard</strong>, or press{' '}
                <kbd className="rounded-md border border-[#CBD5E1] bg-white/80 px-1.5 py-0.5 font-mono text-xs">
                  Ctrl+V
                </kbd>{' '}
                anywhere to snap a sticky note onto the board.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={handlePasteFromClipboard}
              disabled={pasting}
              className="inline-flex items-center gap-2 rounded-2xl border border-[#1E6B5E]/25 bg-[#E5F6EE]/85 px-4 py-2.5 text-sm font-semibold text-[#175B4B] shadow-2xs transition hover:bg-[#D4F0E3]"
            >
              <ClipboardPaste className="h-4 w-4" />
              Paste Clipboard Note
            </motion.button>

            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => {
                setStudyMode((prev) => !prev);
                setCardIndex(0);
                setFlipped(false);
              }}
              disabled={filteredNotes.length === 0}
              className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-semibold transition disabled:opacity-45 ${
                studyMode
                  ? 'border-[#1E6B5E] bg-[#1E6B5E] text-white'
                  : 'border-white/80 bg-white/75 text-[#25323F] hover:bg-white'
              }`}
            >
              <Layers className="h-4 w-4" />
              {studyMode ? 'Back to Note Board' : 'Flashcard Review'}
            </motion.button>
          </div>
        </div>

        {!studyMode && (
          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Note heading (e.g. Chapter 2 Summary)"
                className="glass-input rounded-2xl px-4 py-2.5 text-[15px] font-medium text-[#19232D] outline-none sm:col-span-4"
              />

              {/* Course / Subject Picker + Add New Course Button */}
              <div className="flex items-center gap-2 sm:col-span-5">
                {addingCourse ? (
                  <div className="flex flex-1 items-center gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={newCourseName}
                      onChange={(e) => setNewCourseName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateCourse();
                        } else if (e.key === 'Escape') {
                          setAddingCourse(false);
                          setNewCourseName('');
                        }
                      }}
                      placeholder="New course name (e.g. Enterprise Arch)"
                      className="glass-input flex-1 rounded-2xl px-3.5 py-2.5 text-sm text-[#19232D] outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCreateCourse}
                      className="rounded-xl bg-[#1E6B5E] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#175449]"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingCourse(false);
                        setNewCourseName('');
                      }}
                      className="rounded-xl bg-white/75 p-2 text-[#64748B] hover:bg-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <select
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="glass-input flex-1 rounded-2xl px-3.5 py-2.5 text-sm font-medium text-[#19232D] outline-none"
                    >
                      {availableCourses.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setAddingCourse(true)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl border border-[#1E6B5E]/25 bg-white/75 px-3 py-2.5 text-xs font-semibold text-[#1E6B5E] transition hover:bg-white"
                      title="Add a new course/subject"
                    >
                      <FolderPlus className="h-4 w-4" />
                      Add Course
                    </button>
                  </>
                )}
              </div>

              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Tags: exam, formula..."
                className="glass-input rounded-2xl px-3.5 py-2.5 text-sm text-[#19232D] outline-none sm:col-span-3"
              />
            </div>

            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your study notes, formulas, or paste lecture snippets here..."
              className="glass-input w-full rounded-2xl px-4 py-3 text-[15px] leading-relaxed text-[#19232D] outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#5F6D7A]">
                  Paper Tint:
                </span>
                <div className="flex items-center gap-2">
                  {Object.entries(NOTE_THEMES).map(([key, theme]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setColorTheme(key)}
                      title={theme.label}
                      className={`h-7 w-7 rounded-full border-2 transition-transform ${theme.dot} ${
                        colorTheme === key
                          ? 'scale-115 ring-2 ring-[#1E6B5E] ring-offset-2'
                          : 'hover:scale-105'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                type="submit"
                disabled={pasting || !content.trim()}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#1E6B5E] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#175449] disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {pasting ? 'Pasting...' : 'Paste Note to Board'}
              </motion.button>
            </div>
          </form>
        )}
      </motion.section>

      {/* Fixed Flashcard Study Mode (Two-Phase Flip without CSS backface culling bugs) */}
      <AnimatePresence mode="wait">
        {studyMode && currentFlashcard && (
          <motion.section
            key="flashcard-mode"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="glass-panel rounded-3xl p-6 sm:p-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E5F6EE] px-3 py-1 text-xs font-semibold text-[#175B4B]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Active Recall Mode
                </span>
                <h3 className="mt-2 font-editorial text-2xl font-semibold text-[#19232D]">
                  Card {(cardIndex % filteredNotes.length) + 1} of {filteredNotes.length}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFlipped(false);
                    setCardIndex((prev) =>
                      prev === 0 ? filteredNotes.length - 1 : prev - 1
                    );
                  }}
                  className="rounded-xl border border-[#CBD5E1] bg-white/85 px-4 py-2 text-sm font-semibold text-[#24313D] hover:bg-white"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFlipped(false);
                    setCardIndex((prev) => (prev + 1) % filteredNotes.length);
                  }}
                  className="rounded-xl bg-[#1E6B5E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#175449]"
                >
                  Next Card
                </button>
              </div>
            </div>

            <div className="mt-6 flex justify-center" style={{ perspective: 1100 }}>
              <AnimatePresence mode="wait">
                {!flipped ? (
                  <motion.div
                    key={`front-${currentFlashcard._id}`}
                    onClick={() => setFlipped(true)}
                    initial={{ rotateY: -90, opacity: 0 }}
                    animate={{ rotateY: 0, opacity: 1 }}
                    exit={{ rotateY: 90, opacity: 0 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    className="flex min-h-[260px] w-full max-w-2xl cursor-pointer flex-col items-center justify-center rounded-3xl border border-white/90 bg-white/92 p-8 text-center shadow-xl"
                  >
                    <span className="rounded-full bg-[#EEF3F8] px-3 py-1 text-xs font-semibold text-[#334155]">
                      {currentFlashcard.subject}
                    </span>
                    <h4 className="mt-4 font-editorial text-3xl font-semibold text-[#19232D]">
                      {currentFlashcard.title}
                    </h4>
                    <p className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-[#1E6B5E]">
                      <RotateCw className="h-4 w-4" />
                      Click card to reveal your study notes
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key={`back-${currentFlashcard._id}`}
                    onClick={() => setFlipped(false)}
                    initial={{ rotateY: -90, opacity: 0 }}
                    animate={{ rotateY: 0, opacity: 1 }}
                    exit={{ rotateY: 90, opacity: 0 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    className="flex min-h-[260px] w-full max-w-2xl cursor-pointer flex-col justify-between rounded-3xl border border-[#CFE3DA] bg-[#F7FCFA] p-8 shadow-xl"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-[#1E6B5E]">
                          {currentFlashcard.subject}
                        </span>
                        <span className="font-mono text-xs text-[#64748B]">Answer / Notes</span>
                      </div>
                      <h4 className="mt-1 font-editorial text-xl font-semibold text-[#19232D]">
                        {currentFlashcard.title}
                      </h4>
                      <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-[#19232D]">
                        {currentFlashcard.content}
                      </p>
                    </div>
                    <div className="mt-6 flex items-center justify-end gap-1.5 text-xs font-medium text-[#1E6B5E]">
                      <RotateCw className="h-3.5 w-3.5" />
                      Click card to flip back
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Filter & Courses Toolbar */}
      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter notes by title, keyword, or tag..."
            className="glass-input w-full rounded-xl py-2 pr-8 pl-10 text-sm text-[#19232D] outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-0.5 text-[#64748B]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubjectFilter('All')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              subjectFilter === 'All'
                ? 'bg-[#1E6B5E] text-white shadow-xs'
                : 'bg-white/65 text-[#475569] hover:bg-white'
            }`}
          >
            All Courses
          </button>

          {availableCourses.map((sub) => {
            const active = subjectFilter === sub;
            const isRemovable =
              sub.toLowerCase() !== 'general' &&
              (courses || []).some((c) => c.toLowerCase() === sub.toLowerCase());
            return (
              <div key={sub} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => setSubjectFilter(sub)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#1E6B5E] text-white shadow-xs'
                      : 'bg-white/65 text-[#475569] hover:bg-white'
                  } ${isRemovable ? 'rounded-r-none' : ''}`}
                >
                  {sub}
                </button>
                {isRemovable && (
                  <button
                    type="button"
                    onClick={() => {
                      if (subjectFilter === sub) setSubjectFilter('All');
                      if (subject === sub) setSubject('General');
                      onDeleteCourse(sub);
                    }}
                    title={`Remove ${sub} course`}
                    className={`rounded-r-xl border-l border-black/10 px-1.5 py-1.5 text-xs transition ${
                      active
                        ? 'bg-[#1E6B5E] text-white/80 hover:text-white'
                        : 'bg-white/65 text-[#64748B] hover:bg-[#FEE8E2] hover:text-[#B54728]'
                    }`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => setAddingCourse(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-dashed border-[#1E6B5E]/40 bg-white/50 px-2.5 py-1.5 text-xs font-semibold text-[#1E6B5E] transition hover:bg-white"
          >
            <Plus className="h-3.5 w-3.5" />
            New Course
          </button>
        </div>
      </div>

      {/* Note Cards Masonry/Grid */}
      {filteredNotes.length === 0 ? (
        <div className="glass-panel rounded-3xl p-12 text-center">
          <BookOpen className="mx-auto h-10 w-10 text-[#1E6B5E]/70" />
          <h3 className="mt-3 font-editorial text-2xl font-semibold text-[#19232D]">
            Your Study Board is clear
          </h3>
          <p className="mt-1 text-sm text-[#54626F]">
            Write a note above, press <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-xs">Ctrl+V</kbd> to paste from clipboard, or paste an answer from the Study Chatbot!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {filteredNotes.map((note, idx) => {
              const theme = NOTE_THEMES[note.colorTheme] || NOTE_THEMES.ivory;
              const isJustPasted = recentlyPastedId === note._id;

              return (
                <motion.article
                  key={note._id}
                  layout
                  initial={
                    isJustPasted
                      ? { opacity: 0, y: -42, scale: 1.14, rotate: -5 }
                      : { opacity: 0, y: 24, scale: 0.96, rotate: note.rotation || 0 }
                  }
                  whileInView={{
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    rotate: note.rotation || 0,
                  }}
                  viewport={{ once: true, amount: 0.12 }}
                  whileHover={{
                    y: -6,
                    rotate: 0,
                    scale: 1.015,
                    transition: { type: 'spring', stiffness: 360, damping: 24 },
                  }}
                  exit={{ opacity: 0, scale: 0.9, y: 12 }}
                  transition={
                    isJustPasted
                      ? { type: 'spring', stiffness: 320, damping: 18 }
                      : { duration: 0.36, delay: Math.min(idx * 0.04, 0.25) }
                  }
                  className={`relative flex flex-col justify-between rounded-3xl border p-5 pt-7 backdrop-blur-xl shadow-[0_12px_30px_-10px_rgba(24,38,52,0.12)] ${theme.card}`}
                >
                  <motion.div
                    initial={isJustPasted ? { scaleX: 0, opacity: 0 } : false}
                    animate={{ scaleX: 1, opacity: 1 }}
                    transition={{ duration: 0.35, delay: isJustPasted ? 0.12 : 0 }}
                    className={`pointer-events-none absolute -top-2.5 left-1/2 h-5 w-20 -translate-x-1/2 -rotate-1 rounded-sm backdrop-blur-xs shadow-2xs ${theme.tape}`}
                  />

                  {isJustPasted && (
                    <motion.span
                      initial={{ opacity: 0.7, scale: 0.95 }}
                      animate={{ opacity: 0, scale: 1.08 }}
                      transition={{ duration: 0.85, ease: 'easeOut' }}
                      className="pointer-events-none absolute inset-0 rounded-3xl ring-2 ring-[#1E6B5E]"
                    />
                  )}

                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${theme.badge}`}>
                        {note.subject}
                      </span>

                      <div className="flex items-center gap-1">
                        {note.pasteOrigin === 'rag-chat' && (
                          <span className="rounded-full bg-white/75 px-2 py-0.5 text-[11px] font-semibold text-[#1E6B5E]">
                            Study AI
                          </span>
                        )}
                        {note.pasteOrigin === 'clipboard' && (
                          <span className="rounded-full bg-white/75 px-2 py-0.5 text-[11px] font-semibold text-[#3B5978]">
                            Pasted
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onTogglePin(note._id)}
                          title={note.pinned ? 'Unpin note' : 'Pin to top'}
                          className={`rounded-xl p-1.5 transition ${
                            note.pinned
                              ? 'bg-[#1E6B5E] text-white'
                              : 'text-[#64748B] hover:bg-white/70 hover:text-[#19232D]'
                          }`}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <h3 className="mt-3 font-editorial text-xl font-semibold leading-snug text-[#19232D]">
                      {note.title}
                    </h3>

                    <p className="mt-2.5 whitespace-pre-line text-[14.5px] leading-relaxed text-[#2F3B47]">
                      {note.content}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-black/6 pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs text-[#64748B]">
                        {formatShortTime(note.updatedAt || note.createdAt)}
                      </span>
                      {(note.tags || []).slice(0, 2).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-white/65 px-2 py-0.5 text-[11px] font-medium text-[#475569]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleCopy(note)}
                        title="Copy note"
                        className="rounded-xl p-1.5 text-[#54626F] transition hover:bg-white/80 hover:text-[#19232D]"
                      >
                        {copiedId === note._id ? (
                          <Check className="h-4 w-4 text-[#1E6B5E]" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingNote({
                            ...note,
                            tagsText: (note.tags || []).join(', '),
                          })
                        }
                        title="Edit note"
                        className="rounded-xl p-1.5 text-[#54626F] transition hover:bg-white/80 hover:text-[#19232D]"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteNote(note._id)}
                        title="Delete note"
                        className="rounded-xl p-1.5 text-[#54626F] transition hover:bg-[#FEE8E2] hover:text-[#B54728]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Edit Note Glass Modal */}
      <AnimatePresence>
        {editingNote && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingNote(null)}
              className="fixed inset-0 bg-[#19232D]/25 backdrop-blur-xs"
            />
            <motion.form
              onSubmit={handleSaveEdit}
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              className="glass-panel relative z-10 w-full max-w-lg space-y-4 rounded-3xl p-6"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-editorial text-2xl font-semibold text-[#19232D]">
                  Edit Study Note
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingNote(null)}
                  className="rounded-xl p-1.5 text-[#54626F] hover:bg-white/80"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <input
                type="text"
                required
                value={editingNote.title}
                onChange={(e) => setEditingNote({ ...editingNote, title: e.target.value })}
                className="glass-input w-full rounded-2xl px-4 py-2.5 text-base font-medium outline-none"
              />

              <div className="grid grid-cols-2 gap-3">
                <select
                  value={editingNote.subject}
                  onChange={(e) => setEditingNote({ ...editingNote, subject: e.target.value })}
                  className="glass-input rounded-2xl px-3.5 py-2 text-sm outline-none"
                >
                  {availableCourses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editingNote.tagsText || ''}
                  onChange={(e) =>
                    setEditingNote({
                      ...editingNote,
                      tagsText: e.target.value,
                      tags: e.target.value
                        .split(',')
                        .map((t) => t.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="Tags (comma separated)"
                  className="glass-input rounded-2xl px-3.5 py-2 text-sm outline-none"
                />
              </div>

              <textarea
                rows={5}
                required
                value={editingNote.content}
                onChange={(e) => setEditingNote({ ...editingNote, content: e.target.value })}
                className="glass-input w-full rounded-2xl px-4 py-3 text-[15px] leading-relaxed outline-none"
              />

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {Object.entries(NOTE_THEMES).map(([key, theme]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setEditingNote({ ...editingNote, colorTheme: key })}
                      className={`h-6 w-6 rounded-full border-2 ${theme.dot} ${
                        editingNote.colorTheme === key ? 'ring-2 ring-[#1E6B5E] ring-offset-1' : ''
                      }`}
                    />
                  ))}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingNote(null)}
                    className="rounded-xl border border-[#CBD5E1] bg-white/75 px-4 py-2 text-sm font-semibold text-[#334155]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#1E6B5E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#175449]"
                  >
                    Save Note
                  </button>
                </div>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
