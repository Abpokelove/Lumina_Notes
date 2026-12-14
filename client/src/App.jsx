import { useCallback, useEffect, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import {
  BookOpen,
  Bot,
  CheckCircle2,
  FileText,
  Loader2,
  LogOut,
  NotebookPen,
  PenTool,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import { getStoredToken, setStoredToken, studyApi } from './api/studyApi';
import AuthScreen from './components/AuthScreen';
import NotesBoard from './components/NotesBoard';
import WhiteboardCanvas from './components/WhiteboardCanvas';
import RagChatbot from './components/RagChatbot';
import ToastContainer from './components/ToastContainer';

const NAV_TABS = [
  { id: 'notes', label: 'Notes & Sticky Board', icon: NotebookPen },
  { id: 'whiteboard', label: 'Whiteboard Studio', icon: PenTool },
  { id: 'rag', label: 'Study Chatbot', icon: Bot },
];

export default function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [user, setUser] = useState(null);

  const [activeTab, setActiveTab] = useState('notes');
  const [notes, setNotes] = useState([]);
  const [courses, setCourses] = useState(['General']);
  const [boards, setBoards] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recentlyPastedId, setRecentlyPastedId] = useState(null);
  const [toasts, setToasts] = useState([]);

  // Scroll-linked parallax & progress animations
  const { scrollY, scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 30,
    restDelta: 0.001,
  });
  const orbOneY = useTransform(scrollY, [0, 900], [0, 120]);
  const orbTwoY = useTransform(scrollY, [0, 900], [0, -95]);
  const heroScale = useTransform(scrollY, [0, 260], [1, 0.985]);

  const addToast = useCallback((message, type = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const handleLogout = useCallback(() => {
    setStoredToken('');
    setUser(null);
    setNotes([]);
    setBoards([]);
    setDocuments([]);
    setMessages([]);
  }, []);

  const loadWorkspace = useCallback(async () => {
    try {
      const [notesRes, boardsRes, docsRes, msgsRes] = await Promise.all([
        studyApi.getNotes(),
        studyApi.getWhiteboards(),
        studyApi.getDocuments(),
        studyApi.getMessages(),
      ]);

      setNotes(notesRes.notes || []);
      setBoards(boardsRes.boards || []);
      setDocuments(docsRes.documents || []);
      setMessages(msgsRes.messages || []);
    } catch (err) {
      if (err.status === 401) {
        handleLogout();
      } else {
        addToast(err.message || 'Could not sync workspace', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [addToast, handleLogout]);

  // Verify stored token on startup
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }

    studyApi
      .me()
      .then((res) => {
        setUser(res.user);
        setCourses(res.user?.courses?.length ? res.user.courses : ['General']);
      })
      .catch(() => {
        setStoredToken('');
        setUser(null);
      })
      .finally(() => {
        setAuthChecking(false);
      });
  }, []);

  useEffect(() => {
    if (user) {
      setLoading(true);
      loadWorkspace();
    }
  }, [user, loadWorkspace]);

  const handleAuthSuccess = async (mode, payload) => {
    const res =
      mode === 'register'
        ? await studyApi.register(payload)
        : await studyApi.login(payload);

    setStoredToken(res.token);
    setUser(res.user);
    setCourses(res.user?.courses?.length ? res.user.courses : ['General']);
    addToast(`Welcome${mode === 'register' ? '' : ' back'}, ${res.user.name}!`);
  };

  // Course Actions
  const handleAddCourse = async (name) => {
    try {
      const res = await studyApi.addCourse(name);
      setCourses(res.courses || ['General']);
      addToast(`Added course "${name}"`);
    } catch (err) {
      addToast(err.message || 'Could not add course', 'error');
    }
  };

  const handleDeleteCourse = async (name) => {
    try {
      const res = await studyApi.deleteCourse(name);
      setCourses(res.courses || ['General']);
      addToast(`Removed course "${name}"`);
    } catch (err) {
      addToast(err.message || 'Could not remove course', 'error');
    }
  };

  // Note Actions
  const handleCreateNote = async (payload) => {
    const created = await studyApi.createNote(payload);
    setRecentlyPastedId(created._id);
    setTimeout(() => setRecentlyPastedId(null), 1600);
    await loadWorkspace();
    addToast(`Pasted "${created.title}" onto your Study Board`);
    return created;
  };

  const handleUpdateNote = async (id, payload) => {
    await studyApi.updateNote(id, payload);
    await loadWorkspace();
    addToast('Study note updated');
  };

  const handleTogglePin = async (id) => {
    await studyApi.togglePinNote(id);
    await loadWorkspace();
  };

  const handleDeleteNote = async (id) => {
    await studyApi.deleteNote(id);
    await loadWorkspace();
    addToast('Note removed');
  };

  // Whiteboard Actions
  const handleSaveBoard = async (id, payload) => {
    await studyApi.updateWhiteboard(id, payload);
    await loadWorkspace();
    addToast('Whiteboard saved');
  };

  const handleCreateBoard = async (payload) => {
    const created = await studyApi.createWhiteboard(payload);
    await loadWorkspace();
    addToast(`Created "${created.title}"`);
    return created;
  };

  const handleDeleteBoard = async (id) => {
    await studyApi.deleteWhiteboard(id);
    await loadWorkspace();
    addToast('Whiteboard deleted');
  };

  // Study Library & Chatbot Actions
  const handleUploadDocument = async (file) => {
    try {
      const uploaded = await studyApi.uploadDocument(file);
      await loadWorkspace();
      addToast(
        uploaded.usedOcr
          ? `Scanned & indexed "${uploaded.title}" via OCR`
          : `Added "${uploaded.title}" to your Study Library`
      );
    } catch (err) {
      addToast(err.message || 'Upload failed', 'error');
    }
  };

  const handleDeleteDocument = async (id) => {
    await studyApi.deleteDocument(id);
    await loadWorkspace();
    addToast('Document removed');
  };

  const handleAskRag = async (payload) => {
    try {
      const res = await studyApi.askRag(payload);
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
    } catch (err) {
      addToast(err.message || 'Could not generate answer', 'error');
    }
  };

  const handleClearMessages = async () => {
    await studyApi.clearMessages();
    setMessages([]);
    addToast('Study chat cleared');
  };

  const handlePasteRagAnswerToNotes = async (answerContent) => {
    const cleanText = answerContent.replace(/\*\*/g, '').replace(/\*/g, '');
    const firstLine = cleanText.split('\n')[0].slice(0, 48) || 'Study Assistant Note';
    await handleCreateNote({
      title: firstLine,
      content: cleanText,
      subject: 'Study Notes',
      colorTheme: 'sky',
      pasteOrigin: 'rag-chat',
      tags: ['Study AI'],
    });
    setActiveTab('notes');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="glass-panel flex items-center gap-3 rounded-2xl px-6 py-4 text-sm font-semibold text-[#19232D]">
          <Loader2 className="h-5 w-5 animate-spin text-[#1E6B5E]" />
          Loading your StudyDesk...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen onAuthSuccess={handleAuthSuccess} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="relative min-h-screen overflow-x-clip pb-16">
      {/* Scroll-Driven Parallax Ambient Orbs */}
      <motion.div
        style={{ y: orbOneY }}
        className="pointer-events-none fixed -top-24 -left-24 -z-10 h-96 w-96 rounded-full bg-[#9BD9C7]/45 blur-3xl"
      />
      <motion.div
        style={{ y: orbTwoY }}
        className="pointer-events-none fixed top-24 -right-24 -z-10 h-[420px] w-[420px] rounded-full bg-[#B9C9F8]/45 blur-3xl"
      />
      <div className="pointer-events-none fixed bottom-0 left-1/3 -z-10 h-80 w-96 rounded-full bg-[#FAD4BE]/40 blur-3xl" />

      {/* Top Scroll Progress Bar */}
      <motion.div
        style={{ scaleX: smoothProgress }}
        className="fixed top-0 right-0 left-0 z-50 h-1 origin-left bg-gradient-to-r from-[#1E6B5E] via-[#3B82F6] to-[#C46841]"
      />

      {/* Sticky Frosted Glass Header */}
      <header className="sticky top-0 z-40 border-b border-white/75 bg-white/55 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1E6B5E] to-[#2B8A78] text-white shadow-sm">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="font-editorial text-xl font-semibold leading-tight text-[#19232D]">
                Lumina StudyDesk
              </div>
              <div className="flex items-center gap-2 text-xs text-[#54626F]">
                <span>{user.name}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-medium text-[#1E6B5E]">
                  <CheckCircle2 className="h-3 w-3" />
                  Cloud Synced
                </span>
              </div>
            </div>
          </div>

          {/* Animated Tab Navigation */}
          <nav className="flex flex-wrap items-center gap-1 rounded-2xl border border-white/85 bg-white/55 p-1.5 shadow-2xs">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                    active ? 'text-white' : 'text-[#3B4856] hover:text-[#19232D]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mainNavPill"
                      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-[#1E6B5E] shadow-sm"
                    />
                  )}
                  <Icon className="relative z-10 h-4 w-4" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Sign Out Button */}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-white/85 bg-white/70 px-3.5 py-2 text-xs font-semibold text-[#475569] transition hover:bg-white hover:text-[#B54728]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-7 sm:px-8">
        {/* Scroll-Reactive Frosted Hero Strip */}
        <motion.section
          style={{ scale: heroScale }}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="glass-panel flex flex-col justify-between gap-5 rounded-3xl p-6 lg:flex-row lg:items-center"
        >
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E5F6EE] px-3 py-1 text-xs font-semibold text-[#175B4B]">
              <Sparkles className="h-3.5 w-3.5" />
              {user.studyFocus || 'Personal Study Workspace'}
            </span>
            <h1 className="mt-2.5 font-editorial text-3xl font-semibold text-[#19232D] sm:text-4xl">
              Capture ideas, sketch concepts & ask your documents.
            </h1>
            <p className="mt-1.5 text-[15px] leading-relaxed text-[#475569]">
              Snap sticky notes with peel-and-stick animations, brainstorm on the interactive
              whiteboard, and upload PDFs or lecture notes to ask your Study Assistant.
            </p>
          </div>

          {/* Quick Telemetry Pills */}
          <div className="grid shrink-0 grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('notes')}
              className="glass-card rounded-2xl px-4 py-3 text-left"
            >
              <StickyNote className="h-5 w-5 text-[#1E6B5E]" />
              <div className="mt-2 font-mono text-2xl font-bold text-[#19232D]">
                {loading ? '—' : notes.length}
              </div>
              <div className="text-xs font-medium text-[#54626F]">Study Notes</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('whiteboard')}
              className="glass-card rounded-2xl px-4 py-3 text-left"
            >
              <PenTool className="h-5 w-5 text-[#3B5978]" />
              <div className="mt-2 font-mono text-2xl font-bold text-[#19232D]">
                {loading ? '—' : boards.length}
              </div>
              <div className="text-xs font-medium text-[#54626F]">Whiteboards</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('rag')}
              className="glass-card rounded-2xl px-4 py-3 text-left"
            >
              <FileText className="h-5 w-5 text-[#C46841]" />
              <div className="mt-2 font-mono text-2xl font-bold text-[#19232D]">
                {loading ? '—' : documents.length}
              </div>
              <div className="text-xs font-medium text-[#54626F]">Study Docs</div>
            </button>
          </div>
        </motion.section>

        {/* Active Studio Workspace */}
        <AnimatePresence mode="wait">
          {activeTab === 'notes' && (
            <motion.div
              key="tab-notes"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
            >
              <NotesBoard
                notes={notes}
                courses={courses}
                recentlyPastedId={recentlyPastedId}
                onCreateNote={handleCreateNote}
                onUpdateNote={handleUpdateNote}
                onTogglePin={handleTogglePin}
                onDeleteNote={handleDeleteNote}
                onAddCourse={handleAddCourse}
                onDeleteCourse={handleDeleteCourse}
                onNotify={addToast}
              />
            </motion.div>
          )}

          {activeTab === 'whiteboard' && (
            <motion.div
              key="tab-whiteboard"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
            >
              <WhiteboardCanvas
                boards={boards}
                onSaveBoard={handleSaveBoard}
                onCreateBoard={handleCreateBoard}
                onDeleteBoard={handleDeleteBoard}
                onNotify={addToast}
              />
            </motion.div>
          )}

          {activeTab === 'rag' && (
            <motion.div
              key="tab-rag"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
            >
              <RagChatbot
                documents={documents}
                messages={messages}
                onUploadDocument={handleUploadDocument}
                onDeleteDocument={handleDeleteDocument}
                onAskRag={handleAskRag}
                onClearMessages={handleClearMessages}
                onPasteToNotes={handlePasteRagAnswerToNotes}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
