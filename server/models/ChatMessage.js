import mongoose from 'mongoose';

const citationSchema = new mongoose.Schema(
  {
    docId: { type: String },
    docTitle: { type: String },
    chunkIndex: { type: Number },
    snippet: { type: String },
    score: { type: Number },
    sourceType: { type: String, default: 'document' },
  },
  { _id: false }
);

const chatMessageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    mode: {
      type: String,
      enum: ['answer', 'summary', 'quiz'],
      default: 'answer',
    },
    citations: [citationSchema],
  },
  {
    timestamps: true,
  }
);

const ChatMessage = mongoose.model('ChatMessage', chatMessageSchema);
export default ChatMessage;
