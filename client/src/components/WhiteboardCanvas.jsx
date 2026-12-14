import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Circle,
  Download,
  Eraser,
  Highlighter,
  Minus,
  MousePointer2,
  Pen,
  Plus,
  Redo2,
  Save,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { NOTE_THEMES } from '../utils/themes';

const STROKE_COLORS = [
  { name: 'Charcoal', value: '#1E293B' },
  { name: 'Botanical', value: '#1E6B5E' },
  { name: 'Cobalt', value: '#2563EB' },
  { name: 'Terracotta', value: '#C46841' },
  { name: 'Iris', value: '#6D4AFF' },
  { name: 'Amber', value: '#B7791F' },
];

const TOOLS = [
  { id: 'select', label: 'Move', shortcut: 'V', icon: MousePointer2 },
  { id: 'pen', label: 'Pen', shortcut: 'P', icon: Pen },
  { id: 'highlighter', label: 'Highlight', shortcut: 'H', icon: Highlighter },
  { id: 'line', label: 'Line', shortcut: 'L', icon: Minus },
  { id: 'arrow', label: 'Arrow', shortcut: 'A', icon: ArrowUpRight },
  { id: 'rect', label: 'Box', shortcut: 'R', icon: Square },
  { id: 'circle', label: 'Circle', shortcut: 'C', icon: Circle },
  { id: 'text', label: 'Text', shortcut: 'T', icon: Type },
  { id: 'sticky', label: 'Sticky', shortcut: 'S', icon: StickyNote },
  { id: 'eraser', label: 'Eraser', shortcut: 'E', icon: Eraser },
];

function drawStroke(ctx, stroke) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.tool === 'highlighter') {
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = Math.max(14, stroke.width * 3.5);
  } else {
    ctx.globalAlpha = 1;
    ctx.lineWidth = stroke.width || 3;
  }

  ctx.strokeStyle = stroke.color || '#1E293B';
  ctx.fillStyle = stroke.color || '#1E293B';

  if (stroke.tool === 'pen' || stroke.tool === 'highlighter') {
    const pts = stroke.points || [];
    if (pts.length === 0) {
      ctx.restore();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) / 2;
      const midY = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  } else if (stroke.start && stroke.end) {
    const { x: x1, y: y1 } = stroke.start;
    const { x: x2, y: y2 } = stroke.end;

    if (stroke.tool === 'line' || stroke.tool === 'arrow') {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      if (stroke.tool === 'arrow') {
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const headLen = 12 + (stroke.width || 2);
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(
          x2 - headLen * Math.cos(angle - Math.PI / 6),
          y2 - headLen * Math.sin(angle - Math.PI / 6)
        );
        ctx.moveTo(x2, y2);
        ctx.lineTo(
          x2 - headLen * Math.cos(angle + Math.PI / 6),
          y2 - headLen * Math.sin(angle + Math.PI / 6)
        );
        ctx.stroke();
      }
    } else if (stroke.tool === 'rect') {
      ctx.beginPath();
      ctx.roundRect(
        Math.min(x1, x2),
        Math.min(y1, y2),
        Math.abs(x2 - x1),
        Math.abs(y2 - y1),
        10
      );
      ctx.stroke();
    } else if (stroke.tool === 'circle') {
      const rx = Math.abs(x2 - x1) / 2;
      const ry = Math.abs(y2 - y1) / 2;
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(2, rx), Math.max(2, ry), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export default function WhiteboardCanvas({
  boards,
  onSaveBoard,
  onCreateBoard,
  onDeleteBoard,
  onNotify,
}) {
  const [activeBoardId, setActiveBoardId] = useState(null);
  const [title, setTitle] = useState('Study Concept Canvas');
  const [backgroundStyle, setBackgroundStyle] = useState('dots');

  const [strokes, setStrokes] = useState([]);
  const [stickies, setStickies] = useState([]);
  const [texts, setTexts] = useState([]);
  const [history, setHistory] = useState([]);
  const [redoStack, setRedoStack] = useState([]);

  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState('#1E293B');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [saving, setSaving] = useState(false);

  // Interactive drawing & overlays
  const [draftStroke, setDraftStroke] = useState(null);
  const [textInputPos, setTextInputPos] = useState(null);
  const [textDraft, setTextDraft] = useState('');
  const [stickyInputPos, setStickyInputPos] = useState(null);
  const [stickyDraft, setStickyDraft] = useState('');
  const [stickyColor, setStickyColor] = useState('butter');

  const canvasRef = useRef(null);
  const boardContainerRef = useRef(null);

  // Sync active board when boards load
  useEffect(() => {
    if (!boards || boards.length === 0) return;
    const target = boards.find((b) => b._id === activeBoardId) || boards[0];
    if (target && target._id !== activeBoardId) {
      setActiveBoardId(target._id);
      setTitle(target.title);
      setBackgroundStyle(target.backgroundStyle || 'dots');
      setStrokes(target.strokes || []);
      setStickies(target.stickies || []);
      setTexts(target.texts || []);
      setHistory([]);
      setRedoStack([]);
    }
  }, [boards, activeBoardId]);

  const selectBoard = (board) => {
    setActiveBoardId(board._id);
    setTitle(board.title);
    setBackgroundStyle(board.backgroundStyle || 'dots');
    setStrokes(board.strokes || []);
    setStickies(board.stickies || []);
    setTexts(board.texts || []);
    setHistory([]);
    setRedoStack([]);
  };

  // Render strokes + texts onto HTML5 canvas
  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    strokes.forEach((s) => drawStroke(ctx, s));
    if (draftStroke) drawStroke(ctx, draftStroke);

    // Draw typed text annotations cleanly on canvas
    texts.forEach((t) => {
      ctx.save();
      ctx.fillStyle = t.color || '#1E293B';
      ctx.font = `600 ${t.fontSize || 17}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    });

    ctx.restore();
  }, [strokes, draftStroke, texts]);

  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas]);

  useEffect(() => {
    const onResize = () => redrawCanvas();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [redrawCanvas]);

  const pushHistory = () => {
    setHistory((prev) => [...prev.slice(-24), { strokes, stickies, texts }]);
    setRedoStack([]);
  };

  const getPointerPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: Math.round(e.clientX - rect.left),
      y: Math.round(e.clientY - rect.top),
    };
  };

  const eraseAtPoint = (pt) => {
    const threshold = 22;
    let changed = false;

    const nextStrokes = strokes.filter((s) => {
      if (s.points?.length) {
        const hit = s.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < threshold);
        if (hit) changed = true;
        return !hit;
      }
      if (s.start && s.end) {
        const midX = (s.start.x + s.end.x) / 2;
        const midY = (s.start.y + s.end.y) / 2;
        const hit =
          Math.hypot(s.start.x - pt.x, s.start.y - pt.y) < threshold ||
          Math.hypot(s.end.x - pt.x, s.end.y - pt.y) < threshold ||
          Math.hypot(midX - pt.x, midY - pt.y) < threshold;
        if (hit) changed = true;
        return !hit;
      }
      return true;
    });

    const nextTexts = texts.filter((t) => {
      const hit = Math.abs(t.x - pt.x) < 90 && Math.abs(t.y - pt.y) < 24;
      if (hit) changed = true;
      return !hit;
    });

    if (changed) {
      pushHistory();
      setStrokes(nextStrokes);
      setTexts(nextTexts);
    }
  };

  const handlePointerDown = (e) => {
    if (tool === 'select') return;
    const pt = getPointerPos(e);

    if (tool === 'text') {
      setTextInputPos(pt);
      setTextDraft('');
      return;
    }

    if (tool === 'sticky') {
      setStickyInputPos(pt);
      setStickyDraft('');
      return;
    }

    if (tool === 'eraser') {
      eraseAtPoint(pt);
      return;
    }

    const id = `str-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (tool === 'pen' || tool === 'highlighter') {
      setDraftStroke({
        id,
        tool,
        color,
        width: strokeWidth,
        points: [pt],
      });
    } else {
      setDraftStroke({
        id,
        tool,
        color,
        width: strokeWidth,
        start: pt,
        end: pt,
        points: [],
      });
    }
  };

  const handlePointerMove = (e) => {
    if (tool === 'eraser' && e.buttons === 1) {
      eraseAtPoint(getPointerPos(e));
      return;
    }
    if (!draftStroke) return;
    const pt = getPointerPos(e);

    if (draftStroke.tool === 'pen' || draftStroke.tool === 'highlighter') {
      setDraftStroke((prev) => ({
        ...prev,
        points: [...prev.points, pt],
      }));
    } else {
      setDraftStroke((prev) => ({
        ...prev,
        end: pt,
      }));
    }
  };

  const handlePointerUp = () => {
    if (!draftStroke) return;
    pushHistory();
    setStrokes((prev) => [...prev, draftStroke]);
    setDraftStroke(null);
  };

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setRedoStack((r) => [...r, { strokes, stickies, texts }]);
    setStrokes(prev.strokes);
    setStickies(prev.stickies);
    setTexts(prev.texts);
    setHistory((h) => h.slice(0, -1));
  }, [history, strokes, stickies, texts]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistory((h) => [...h, { strokes, stickies, texts }]);
    setStrokes(next.strokes);
    setStickies(next.stickies);
    setTexts(next.texts);
    setRedoStack((r) => r.slice(0, -1));
  }, [redoStack, strokes, stickies, texts]);

  const handleCommitText = (e) => {
    e.preventDefault();
    if (!textDraft.trim() || !textInputPos) {
      setTextInputPos(null);
      return;
    }
    pushHistory();
    setTexts((prev) => [
      ...prev,
      {
        id: `txt-${Date.now()}`,
        text: textDraft.trim(),
        x: textInputPos.x,
        y: textInputPos.y,
        color,
        fontSize: 17,
      },
    ]);
    setTextInputPos(null);
    setTextDraft('');
  };

  const handleCommitSticky = (e) => {
    e.preventDefault();
    if (!stickyDraft.trim() || !stickyInputPos) {
      setStickyInputPos(null);
      return;
    }
    pushHistory();
    setStickies((prev) => [
      ...prev,
      {
        id: `stk-${Date.now()}`,
        text: stickyDraft.trim(),
        x: Math.max(16, stickyInputPos.x - 95),
        y: Math.max(16, stickyInputPos.y - 40),
        color: stickyColor,
        rotation: Number(((Math.random() - 0.5) * 3).toFixed(2)),
      },
    ]);
    setStickyInputPos(null);
    setStickyDraft('');
    setTool('select');
  };

  const handleStickyDragEnd = (id, info) => {
    setStickies((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              x: Math.max(8, s.x + info.offset.x),
              y: Math.max(8, s.y + info.offset.y),
            }
          : s
      )
    );
  };

  const handleDeleteSticky = (id) => {
    pushHistory();
    setStickies((prev) => prev.filter((s) => s.id !== id));
  };

  const handleClearBoard = () => {
    pushHistory();
    setStrokes([]);
    setStickies([]);
    setTexts([]);
  };

  const handleSave = useCallback(async () => {
    if (!activeBoardId) return;
    setSaving(true);
    try {
      await onSaveBoard(activeBoardId, {
        title: title.trim() || 'Study Canvas',
        backgroundStyle,
        strokes,
        stickies,
        texts,
      });
    } finally {
      setSaving(false);
    }
  }, [activeBoardId, onSaveBoard, title, backgroundStyle, strokes, stickies, texts]);

  // Keyboard shortcuts: Ctrl+Z (Undo), Ctrl+Y / Ctrl+Shift+Z (Redo), Ctrl+S (Save), Tool keys
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') {
          setTextInputPos(null);
          setStickyInputPos(null);
        }
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if (mod && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (mod && key === 's') {
        e.preventDefault();
        handleSave();
        return;
      }

      if (!mod && !e.altKey) {
        const matchedTool = TOOLS.find((t) => t.shortcut.toLowerCase() === key);
        if (matchedTool) {
          e.preventDefault();
          setTool(matchedTool.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleSave]);

  const handleCreateNewBoard = async () => {
    const created = await onCreateBoard({
      title: `Study Canvas ${boards.length + 1}`,
      subject: 'General',
      backgroundStyle: 'dots',
      strokes: [],
      stickies: [],
      texts: [],
    });
    if (created?._id) {
      selectBoard(created);
    }
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const temp = document.createElement('canvas');
    temp.width = canvas.width;
    temp.height = canvas.height;
    const tCtx = temp.getContext('2d');
    tCtx.fillStyle = '#FFFFFF';
    tCtx.fillRect(0, 0, temp.width, temp.height);
    tCtx.drawImage(canvas, 0, 0);

    const link = document.createElement('a');
    link.download = `${(title || 'study-whiteboard').replace(/\s+/g, '-').toLowerCase()}.png`;
    link.href = temp.toDataURL('image/png');
    link.click();
    onNotify('Exported whiteboard snapshot as PNG');
  };

  const bgClass = {
    dots: 'wb-dots',
    grid: 'wb-grid',
    ruled: 'wb-ruled',
    blank: 'wb-blank',
  }[backgroundStyle];

  return (
    <div className="space-y-4">
      {/* Top Board Bar */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={activeBoardId || ''}
            onChange={(e) => {
              const found = boards.find((b) => b._id === e.target.value);
              if (found) selectBoard(found);
            }}
            className="glass-input rounded-2xl px-3.5 py-2 text-sm font-semibold text-[#19232D] outline-none"
          >
            {boards.map((b) => (
              <option key={b._id} value={b._id}>
                {b.title}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Board title"
            className="glass-input rounded-2xl px-3.5 py-2 text-sm font-medium text-[#19232D] outline-none"
          />

          <button
            type="button"
            onClick={handleCreateNewBoard}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-white/80 bg-white/75 px-3.5 py-2 text-sm font-semibold text-[#1E6B5E] transition hover:bg-white"
          >
            <Plus className="h-4 w-4" />
            New Board
          </button>

          {boards.length > 1 && activeBoardId && (
            <button
              type="button"
              onClick={() => onDeleteBoard(activeBoardId)}
              title="Delete current board"
              className="rounded-2xl border border-white/80 bg-white/70 p-2 text-[#64748B] transition hover:bg-[#FEE8E2] hover:text-[#B54728]"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={backgroundStyle}
            onChange={(e) => setBackgroundStyle(e.target.value)}
            className="glass-input rounded-2xl px-3 py-2 text-xs font-semibold text-[#334155] outline-none"
          >
            <option value="dots">Dotted Grid</option>
            <option value="grid">Square Grid</option>
            <option value="ruled">Ruled Paper</option>
            <option value="blank">Clean Glass</option>
          </select>

          <button
            type="button"
            onClick={handleExportPng}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-white/80 bg-white/75 px-3.5 py-2 text-sm font-semibold text-[#334155] transition hover:bg-white"
          >
            <Download className="h-4 w-4" />
            PNG
          </button>

          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#1E6B5E] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#175449] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Board'}
          </motion.button>
        </div>
      </div>

      {/* Drawing Tools Ribbon */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-3xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-1">
          {TOOLS.map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id)}
                title={`${item.label} (${item.shortcut})`}
                className={`relative inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  active ? 'text-white' : 'text-[#3B4856] hover:bg-white/70'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="wbToolPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-[#1E6B5E] shadow-xs"
                  />
                )}
                <Icon className="relative z-10 h-4 w-4" />
                <span className="relative z-10 hidden sm:inline">{item.label}</span>
                <span
                  className={`relative z-10 hidden rounded px-1 font-mono text-[10px] lg:inline ${
                    active ? 'bg-white/20 text-white' : 'bg-black/5 text-[#64748B]'
                  }`}
                >
                  {item.shortcut}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Colors */}
          <div className="flex items-center gap-1.5">
            {STROKE_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setColor(c.value)}
                title={c.name}
                className={`h-6 w-6 rounded-full border-2 border-white shadow-xs transition-transform ${
                  color === c.value ? 'scale-120 ring-2 ring-[#19232D]/40' : 'hover:scale-105'
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>

          {/* Width */}
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[#475569]">{strokeWidth}px</span>
            <input
              type="range"
              min="1.5"
              max="10"
              step="0.5"
              value={strokeWidth}
              onChange={(e) => setStrokeWidth(Number(e.target.value))}
              className="w-20 accent-[#1E6B5E]"
            />
          </div>

          {/* Undo / Redo / Clear */}
          <div className="flex items-center gap-1 border-l border-[#CBD5E1]/70 pl-3">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              title="Undo (Ctrl+Z)"
              className="rounded-xl p-2 text-[#334155] hover:bg-white/80 disabled:opacity-35"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo (Ctrl+Y)"
              className="rounded-xl p-2 text-[#334155] hover:bg-white/80 disabled:opacity-35"
            >
              <Redo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleClearBoard}
              title="Clear whiteboard"
              className="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#B54728] hover:bg-[#FEE8E2]"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Glass Canvas Container */}
      <div
        ref={boardContainerRef}
        className={`relative h-[560px] w-full overflow-hidden rounded-3xl border border-white/85 shadow-[0_18px_46px_-14px_rgba(24,42,64,0.16)] backdrop-blur-xl ${bgClass}`}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className={`h-full w-full touch-none ${
            tool === 'select'
              ? 'cursor-default'
              : tool === 'text'
              ? 'cursor-text'
              : 'cursor-crosshair'
          }`}
        />

        {/* Draggable Sticky Notes overlaid on Whiteboard */}
        <AnimatePresence>
          {stickies.map((stk) => {
            const theme = NOTE_THEMES[stk.color] || NOTE_THEMES.butter;
            return (
              <motion.div
                key={stk.id}
                drag
                dragConstraints={boardContainerRef}
                dragMomentum={false}
                onDragEnd={(_, info) => handleStickyDragEnd(stk.id, info)}
                initial={{ opacity: 0, scale: 1.15, y: -24, rotate: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0, rotate: stk.rotation || 0 }}
                exit={{ opacity: 0, scale: 0.85 }}
                whileDrag={{ scale: 1.04, zIndex: 30, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 20 }}
                style={{ left: stk.x, top: stk.y }}
                className={`group absolute w-52 cursor-grab rounded-2xl border p-3.5 pt-5 shadow-lg backdrop-blur-md active:cursor-grabbing ${theme.card}`}
              >
                <div
                  className={`pointer-events-none absolute -top-2 left-1/2 h-4 w-14 -translate-x-1/2 rounded-xs ${theme.tape}`}
                />
                <button
                  type="button"
                  onClick={() => handleDeleteSticky(stk.id)}
                  className="absolute top-1.5 right-1.5 rounded-lg p-1 text-[#64748B] opacity-0 transition group-hover:opacity-100 hover:bg-white/80 hover:text-[#B54728]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                <p className="whitespace-pre-line text-sm font-medium leading-snug text-[#19232D]">
                  {stk.text}
                </p>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {/* Inline Text Annotation Popover */}
        {textInputPos && (
          <form
            onSubmit={handleCommitText}
            style={{ left: Math.min(textInputPos.x, 520), top: Math.min(textInputPos.y, 460) }}
            className="glass-panel absolute z-30 flex items-center gap-2 rounded-2xl p-2"
          >
            <input
              type="text"
              autoFocus
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              placeholder="Type label & press Enter..."
              className="glass-input rounded-xl px-3 py-1.5 text-sm outline-none"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#1E6B5E] px-3 py-1.5 text-xs font-semibold text-white"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setTextInputPos(null)}
              className="rounded-xl p-1 text-[#64748B]"
            >
              <X className="h-4 w-4" />
            </button>
          </form>
        )}

        {/* Inline Drop Sticky Note Popover */}
        {stickyInputPos && (
          <form
            onSubmit={handleCommitSticky}
            style={{
              left: Math.max(16, Math.min(stickyInputPos.x - 90, 520)),
              top: Math.max(16, Math.min(stickyInputPos.y - 30, 380)),
            }}
            className="glass-panel absolute z-30 w-64 space-y-2.5 rounded-2xl p-3.5"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#19232D]">
              <span>Paste Sticky Note Here</span>
              <button type="button" onClick={() => setStickyInputPos(null)}>
                <X className="h-4 w-4 text-[#64748B]" />
              </button>
            </div>
            <textarea
              rows={3}
              autoFocus
              value={stickyDraft}
              onChange={(e) => setStickyDraft(e.target.value)}
              placeholder="Formula, reminder, or idea..."
              className="glass-input w-full rounded-xl p-2.5 text-sm outline-none"
            />
            <div className="flex items-center justify-between">
              <div className="flex gap-1.5">
                {['butter', 'mint', 'sky', 'peach', 'lavender'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setStickyColor(c)}
                    className={`h-5 w-5 rounded-full border ${NOTE_THEMES[c].dot} ${
                      stickyColor === c ? 'ring-2 ring-[#1E6B5E]' : ''
                    }`}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#1E6B5E] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Stick Note
              </button>
            </div>
          </form>
        )}

        {/* Bottom Hint */}
        <div className="pointer-events-none absolute right-4 bottom-3 rounded-full bg-white/78 px-3.5 py-1 text-xs font-medium text-[#475569] backdrop-blur-md">
          {tool === 'sticky'
            ? 'Click anywhere on the board to stick a draggable note'
            : tool === 'text'
            ? 'Click anywhere to type directly on the whiteboard'
            : tool === 'select'
            ? 'Drag sticky notes around freely • Ctrl+Z Undo • Ctrl+Y Redo'
            : 'Ctrl+Z Undo • Ctrl+Y Redo • Ctrl+S Save • Keys V/P/H/L/A/R/C/T/S/E'}
        </div>
      </div>
    </div>
  );
}
