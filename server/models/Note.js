import mongoose from 'mongoose';

const noteSchema = new mongoose.Schema(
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
      default: 'Untitled Study Note',
    },
    content: {
      type: String,
      required: true,
      trim: true,
    },
    subject: {
      type: String,
      trim: true,
      default: 'General',
    },
    colorTheme: {
      type: String,
      enum: ['ivory', 'mint', 'sky', 'peach', 'lavender', 'butter'],
      default: 'ivory',
    },
    pinned: {
      type: Boolean,
      default: false,
    },
    isSticky: {
      type: Boolean,
      default: true,
    },
    pasteOrigin: {
      type: String,
      enum: ['manual', 'clipboard', 'rag-chat', 'whiteboard'],
      default: 'manual',
    },
    rotation: {
      type: Number,
      default: 0,
    },
    tags: [{ type: String, trim: true }],
    embedding: { type: [Number], default: [] },
    embeddingVersion: { type: String, default: '' },
  },
  {
    timestamps: true,
  }
);

noteSchema.index({ title: 'text', content: 'text', subject: 'text', tags: 'text' });

const Note = mongoose.model('Note', noteSchema);
export default Note;
