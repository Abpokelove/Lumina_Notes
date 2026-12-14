import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  NotebookPen,
  PenTool,
  Sparkles,
  User,
} from 'lucide-react';

export default function AuthScreen({ onAuthSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [studyFocus, setStudyFocus] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await onAuthSuccess(mode, {
        name: name.trim(),
        email: email.trim(),
        studyFocus: studyFocus.trim(),
        password,
      });
    } catch (err) {
      setError(err.message || 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 sm:px-8">
      {/* Ambient Pastel Glass Orbs */}
      <motion.div
        animate={{ y: [0, 18, 0], x: [0, 10, 0] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none fixed -top-24 -left-24 -z-10 h-96 w-96 rounded-full bg-[#9BD9C7]/50 blur-3xl"
      />
      <motion.div
        animate={{ y: [0, -20, 0], x: [0, -12, 0] }}
        transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none fixed -right-24 top-20 -z-10 h-[430px] w-[430px] rounded-full bg-[#B9C9F8]/50 blur-3xl"
      />
      <div className="pointer-events-none fixed bottom-0 left-1/3 -z-10 h-80 w-96 rounded-full bg-[#FAD4BE]/45 blur-3xl" />

      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
        {/* Left Hero Showcase */}
        <motion.div
          initial={{ opacity: 0, x: -18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45 }}
          className="space-y-6 lg:col-span-6"
        >
          <div className="inline-flex items-center gap-2.5 rounded-full border border-white/85 bg-white/65 px-4 py-1.5 text-xs font-semibold text-[#1E6B5E] shadow-2xs backdrop-blur-md">
            <BookOpen className="h-4 w-4" />
            Lumina StudyDesk
          </div>

          <h1 className="font-editorial text-4xl font-semibold leading-tight text-[#19232D] sm:text-5xl">
            Your personal study desk, notes & smart companion.
          </h1>

          <p className="text-base leading-relaxed text-[#475569]">
            Sign in to access your private study board, interactive sketch whiteboards, and
            document-grounded study assistant from anywhere.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              {
                icon: NotebookPen,
                title: 'Sticky Notes',
                desc: 'Pin & paste with spring cards',
                tint: 'text-[#1E6B5E] bg-[#E5F6EE]',
              },
              {
                icon: PenTool,
                title: 'Whiteboard',
                desc: 'Sketch, shapes & hotkeys',
                tint: 'text-[#3B5978] bg-[#E6F1FC]',
              },
              {
                icon: Bot,
                title: 'Study AI',
                desc: 'Ask uploaded PDFs & notes',
                tint: 'text-[#C46841] bg-[#FDECE4]',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="glass-card rounded-2xl p-4">
                  <div
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${item.tint}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="mt-2.5 text-sm font-semibold text-[#19232D]">{item.title}</div>
                  <div className="mt-0.5 text-xs text-[#54626F]">{item.desc}</div>
                </div>
              );
            })}
          </div>
        </motion.div>

        {/* Right Frosted Glass Auth Card */}
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, delay: 0.08 }}
          className="glass-panel rounded-3xl p-6 sm:p-8 lg:col-span-6"
        >
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 rounded-2xl border border-white/85 bg-white/55 p-1.5">
            {[
              { id: 'login', label: 'Sign In' },
              { id: 'register', label: 'Create Account' },
            ].map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setError('');
                  }}
                  className={`relative rounded-xl py-2.5 text-sm font-semibold transition ${
                    active ? 'text-white' : 'text-[#475569] hover:text-[#19232D]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="authTabPill"
                      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-[#1E6B5E] shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-6">
            <h2 className="font-editorial text-2xl font-semibold text-[#19232D]">
              {mode === 'login' ? 'Welcome back, scholar' : 'Start your study workspace'}
            </h2>
            <p className="mt-1 text-sm text-[#54626F]">
              {mode === 'login'
                ? 'Enter your credentials to unlock your saved notes and boards.'
                : 'Your new account comes ready with starter notes, a whiteboard, and a study guide.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="rounded-2xl border border-[#F2C2B4] bg-[#FEF0EC] px-4 py-3 text-sm font-medium text-[#9E3F22]"
                >
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#475569]">
                    Full Name
                  </label>
                  <div className="relative mt-1.5">
                    <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aarav Mehta"
                      className="glass-input w-full rounded-2xl py-2.5 pr-4 pl-10 text-[15px] text-[#19232D] outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#475569]">
                    Study Focus / Major (Optional)
                  </label>
                  <div className="relative mt-1.5">
                    <Sparkles className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="text"
                      value={studyFocus}
                      onChange={(e) => setStudyFocus(e.target.value)}
                      placeholder="e.g. Enterprise Architecture, Computer Science"
                      className="glass-input w-full rounded-2xl py-2.5 pr-4 pl-10 text-[15px] text-[#19232D] outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#475569]">
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@university.edu"
                  className="glass-input w-full rounded-2xl py-2.5 pr-4 pl-10 text-[15px] text-[#19232D] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#475569]">
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'}
                  className="glass-input w-full rounded-2xl py-2.5 pr-11 pl-10 text-[15px] text-[#19232D] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-[#64748B] hover:text-[#19232D]"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.985 }}
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1E6B5E] px-5 py-3 text-[15px] font-semibold text-white shadow-sm transition hover:bg-[#175449] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {mode === 'login' ? 'Signing in...' : 'Creating workspace...'}
                </>
              ) : (
                <>
                  {mode === 'login' ? 'Sign In to StudyDesk' : 'Create Study Account'}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </motion.button>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
