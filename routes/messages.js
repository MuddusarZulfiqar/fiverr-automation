const express = require('express');
const db = require('../db');
const { askClaude } = require('../lib/claude');
const { messageDraftPrompt } = require('../lib/prompts');
const asyncHandler = require('../lib/asyncHandler');
const { streamReportToClient, sseWrite } = require('../lib/streamReport');

const router = express.Router();

router.get('/', (req, res) => {
  const drafts = db.prepare('SELECT * FROM message_drafts ORDER BY created_at DESC LIMIT 20').all();
  res.render('messages', { drafts, error: req.query.error });
});

router.post(
  '/draft',
  asyncHandler(async (req, res) => {
    const { buyer_message, tone } = req.body;
    if (!buyer_message || !buyer_message.trim()) {
      return res.redirect('/messages?error=' + encodeURIComponent('Paste the buyer\'s message first.'));
    }

    const { system, user } = messageDraftPrompt(buyer_message, tone || 'professional');

    try {
      const draftReply = await askClaude(system, user);
      db.prepare(
        'INSERT INTO message_drafts (buyer_message_text, tone, draft_reply) VALUES (?, ?, ?)'
      ).run(buyer_message, tone || 'professional', draftReply);
    } catch (err) {
      return res.redirect('/messages?error=' + encodeURIComponent(err.message));
    }

    res.redirect('/messages');
  })
);

router.post(
  '/draft/stream',
  asyncHandler(async (req, res) => {
    const { buyer_message, tone } = req.body;
    const chosenTone = tone || 'professional';

    res.setHeader('Content-Type', 'text/event-stream');
    if (!buyer_message || !buyer_message.trim()) {
      sseWrite(res, 'error', { message: "Paste the buyer's message first." });
      return res.end();
    }

    const { system, user } = messageDraftPrompt(buyer_message, chosenTone);

    await streamReportToClient(res, system, user, (draftReply) => {
      const result = db
        .prepare('INSERT INTO message_drafts (buyer_message_text, tone, draft_reply) VALUES (?, ?, ?)')
        .run(buyer_message, chosenTone, draftReply);
      const saved = db.prepare('SELECT * FROM message_drafts WHERE id = ?').get(result.lastInsertRowid);
      return { createdAt: saved.created_at, buyerMessage: buyer_message, tone: chosenTone };
    });
  })
);

module.exports = router;
