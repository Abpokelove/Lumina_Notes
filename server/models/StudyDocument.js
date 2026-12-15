import mongoose from 'mongoose';

const chunkSchema = new mongoose.Schema(
  {
    index: { type: Number, required: true },
    text: { type: String, required: true },
    wordCount: { type: Number, default: 0 },
    embedding: { type: [Number], default: [] },
    embeddingVersion: { type: String, default: '' },
  },
  { _id: false }
);

const studyDocumentSchema = new mongoose.Schema(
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
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    fileType: {
      type: String,
      enum: ['pdf', 'txt', 'md', 'csv', 'json', 'sample'],
      default: 'txt',
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    subject: {
      type: String,
      trim: true,
      default: 'General',
    },
    summaryPreview: {
      type: String,
      default: '',
    },
    totalWords: {
      type: Number,
      default: 0,
    },
    totalChunks: {
      type: Number,
      default: 0,
    },
    chunks: [chunkSchema],
  },
  {
    timestamps: true,
  }
);

const StudyDocument = mongoose.model('StudyDocument', studyDocumentSchema);
export default StudyDocument;
