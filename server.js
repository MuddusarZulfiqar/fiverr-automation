require('dotenv').config();
const express = require('express');
const path = require('path');
const db = require('./db');
const { renderMarkdown } = require('./lib/markdown');
const { getSetting } = require('./lib/settings');

const gigsRouter = require('./routes/gigs');
const successScoreRouter = require('./routes/successScore');
const messagesRouter = require('./routes/messages');
const digestRouter = require('./routes/digest');
const profileRouter = require('./routes/profile');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'data', 'uploads')));

// Available in every EJS template as renderMarkdown(...)
app.locals.renderMarkdown = renderMarkdown;

// Available in every EJS template as `profile` (used by the sidebar mini-card)
app.use((req, res, next) => {
  res.locals.profile = {
    firstName: getSetting('profile_first_name'),
    lastName: getSetting('profile_last_name'),
    imagePath: getSetting('profile_image_path'),
  };
  next();
});

app.get('/', (req, res) => {
  const gigs = db.prepare('SELECT * FROM gigs ORDER BY title').all();

  const gigsWithLatest = gigs.map((gig) => {
    const latestSnapshot = db
      .prepare('SELECT * FROM metric_snapshots WHERE gig_id = ? ORDER BY date DESC LIMIT 1')
      .get(gig.id);
    return { gig, latestSnapshot };
  });

  const latestDigest = db
    .prepare("SELECT * FROM ai_reports WHERE type = 'weekly_digest' ORDER BY created_at DESC LIMIT 1")
    .get();

  res.render('index', { gigsWithLatest, latestDigest, error: req.query.error });
});

app.use('/gigs', gigsRouter);
app.use('/success-score', successScoreRouter);
app.use('/messages', messagesRouter);
app.use('/digest', digestRouter);
app.use('/profile', profileRouter);

// 404 for any route that didn't match above
app.use((req, res) => {
  res.status(404).render('error', { status: 404, message: 'Page not found.' });
});

// Catch-all error handler — anything thrown or passed to next() lands here
// instead of Express's default HTML stack-trace page.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).render('error', { status, message: err.message || 'Something went wrong.' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Fiverr Growth Copilot running at http://localhost:${PORT}`);
});
