import mongoose from 'mongoose';

const pointSchema = new mongoose.Schema(
  {
    x: { type: Number, required: true },
    y: { type: Number, required: true },
  },
  { _id: false }
);

const strokeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    tool: {
      type: String,
      enum: ['pen', 'highlighter', 'line', 'arrow', 'rect', 'circle'],
      default: 'pen',
    },
    color: { type: String, default: '#1E293B' },
    width: { type: Number, default: 3 },
    points: [pointSchema],
    start: pointSchema,
    end: pointSchema,
  },
  { _id: false }
);

const boardStickySchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
    x: { type: Number, required: true },
    y: { type: Number, required: true },
    color: {
      type: String,
      enum: ['butter', 'mint', 'sky', 'peach', 'lavender'],
      default: 'butter',
    },
    rotation: { type: Number, default: -1.5 },
  },
  { _id: false }
);

const boardTextSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
    x: { type: Number, required: true },
    y: { type: Number, required: true },
    color: { type: String, default: '#1E293B' },
    fontSize: { type: Number, default: 18 },
  },
  { _id: false }
);

const whiteboardSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      default: 'Study Concept Canvas',
    },
    subject: {
      type: String,
      trim: true,
      default: 'General',
    },
    backgroundStyle: {
      type: String,
      enum: ['dots', 'grid', 'ruled', 'blank'],
      default: 'dots',
    },
    strokes: [strokeSchema],
    stickies: [boardStickySchema],
    texts: [boardTextSchema],
  },
  {
    timestamps: true,
  }
);

const Whiteboard = mongoose.model('Whiteboard', whiteboardSchema);
export default Whiteboard;
