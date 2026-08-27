const express = require('express');
const db = require('../db');
const { askClaude } = require('../lib/claude');
const { weeklyDigestPrompt } = require('../lib/prompts');
const asyncHandler = require('../lib/asyncHandler');
const { streamReportToClient, sseWrite } = require('../lib/streamReport');

const router = express.Router();

function loadDigestContext() {
  const gigs = db.prepare('SELECT * FROM gigs ORDER BY title').all();
  const data = gigs.map((gig) => ({
    gig,
    snapshots: db
      .prepare('SELECT * FROM metric_snapshots WHERE gig_id = ? ORDER BY date DESC LIMIT 4')
      .all(gig.id),
  }));
  const recentReports = db.prepare('SELECT * FROM ai_reports ORDER BY created_at DESC LIMIT 5').all();
  return { gigs, data, recentReports };
}

router.post(
  '/generate',
  asyncHandler(async (req, res) => {
    const { gigs, data, recentReports } = loadDigestContext();
    if (!gigs.length) {
      return res.redirect('/?error=' + encodeURIComponent('Add at least one gig first.'));
    }

    const { system, user } = weeklyDigestPrompt(data, recentReports);

    try {
      const contentMd = await askClaude(system, user);
      db.prepare("INSERT INTO ai_reports (gig_id, type, content_md) VALUES (NULL, 'weekly_digest', ?)").run(
        contentMd
      );
    } catch (err) {
      return res.redirect('/?error=' + encodeURIComponent(err.message));
    }

    res.redirect('/');
  })
);

router.post(
  '/generate/stream',
  asyncHandler(async (req, res) => {
    const { gigs, data, recentReports } = loadDigestContext();

    res.setHeader('Content-Type', 'text/event-stream');
    if (!gigs.length) {
      sseWrite(res, 'error', { message: 'Add at least one gig first.' });
      return res.end();
    }

    const { system, user } = weeklyDigestPrompt(data, recentReports);

    await streamReportToClient(res, system, user, (contentMd) => {
      const result = db
        .prepare("INSERT INTO ai_reports (gig_id, type, content_md) VALUES (NULL, 'weekly_digest', ?)")
        .run(contentMd);
      const saved = db.prepare('SELECT * FROM ai_reports WHERE id = ?').get(result.lastInsertRowid);
      return { createdAt: saved.created_at };
    });
  })
);

module.exports = router;
