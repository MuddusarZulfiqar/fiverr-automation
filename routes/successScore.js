const express = require('express');
const db = require('../db');
const { askClaude } = require('../lib/claude');
const { successScorePrompt } = require('../lib/prompts');
const asyncHandler = require('../lib/asyncHandler');
const { streamReportToClient, sseWrite } = require('../lib/streamReport');

const router = express.Router();

function gigsWithSnapshots() {
  const gigs = db.prepare('SELECT * FROM gigs ORDER BY title').all();
  return gigs.map((gig) => ({
    gig,
    snapshots: db
      .prepare('SELECT * FROM metric_snapshots WHERE gig_id = ? ORDER BY date DESC LIMIT 8')
      .all(gig.id),
  }));
}

router.get('/', (req, res) => {
  const reports = db
    .prepare("SELECT * FROM ai_reports WHERE type = 'success_score' ORDER BY created_at DESC")
    .all();
  res.render('success-score', {
    reports,
    hasGigs: db.prepare('SELECT COUNT(*) c FROM gigs').get().c > 0,
    error: req.query.error,
  });
});

router.post(
  '/analyze',
  asyncHandler(async (req, res) => {
    const data = gigsWithSnapshots();
    if (!data.length) {
      return res.redirect('/success-score?error=' + encodeURIComponent('Add at least one gig first.'));
    }

    const { system, user } = successScorePrompt(data);

    try {
      const contentMd = await askClaude(system, user);
      db.prepare("INSERT INTO ai_reports (gig_id, type, content_md) VALUES (NULL, 'success_score', ?)").run(
        contentMd
      );
    } catch (err) {
      return res.redirect('/success-score?error=' + encodeURIComponent(err.message));
    }

    res.redirect('/success-score');
  })
);

router.post(
  '/analyze/stream',
  asyncHandler(async (req, res) => {
    const data = gigsWithSnapshots();

    res.setHeader('Content-Type', 'text/event-stream');
    if (!data.length) {
      sseWrite(res, 'error', { message: 'Add at least one gig first.' });
      return res.end();
    }

    const { system, user } = successScorePrompt(data);

    await streamReportToClient(res, system, user, (contentMd) => {
      const result = db
        .prepare("INSERT INTO ai_reports (gig_id, type, content_md) VALUES (NULL, 'success_score', ?)")
        .run(contentMd);
      const saved = db.prepare('SELECT * FROM ai_reports WHERE id = ?').get(result.lastInsertRowid);
      return { createdAt: saved.created_at };
    });
  })
);

module.exports = router;
