import Whiteboard from '../models/Whiteboard.js';
import ChatMessage from '../models/ChatMessage.js';

export async function seedUserWorkspace(userId) {
  await Whiteboard.create({
    userId,
    title: 'My Whiteboard',
    subject: 'General',
    backgroundStyle: 'dots',
    strokes: [],
    stickies: [],
    texts: [],
  });

  await ChatMessage.create({
    userId,
    role: 'assistant',
    mode: 'answer',
    content:
      'Welcome to **Study Assistant**! Upload your lecture PDFs or study notes in the Study Library on the left, then ask questions, request summaries, or generate a quick review quiz.',
    citations: [],
  });
}
