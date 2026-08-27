const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { parse } = require('csv-parse/sync');
const db = require('../db');
const { askClaude } = require('../lib/claude');
const { gigAnalysisPrompt, imageBriefPrompt } = require('../lib/prompts');
const asyncHandler = require('../lib/asyncHandler');
const HttpError = require('../lib/httpError');
const { streamReportToClient, sseWrite } = require('../lib/streamReport');
const { buildImageBlock, readImageFile } = require('../lib/imageStore');
const { generateGigImage } = require('../lib/openaiImages');
const { getSetting } = require('../lib/settings');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

const MAX_TAGS = 5;
const MAX_TAG_LENGTH = 20;

const EXT_BY_MIMETYPE = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const imageUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, path.join(__dirname, '..', 'data', 'uploads')),
    filename: (req, file, cb) => {
      // Use the browser-reported mimetype for the extension, not the original
      // filename — filenames can lie about the actual file format (e.g. a
      // WebP saved with a ".png" name), and buildImageBlock() re-detects the
      // real format from file bytes anyway, so this is just for a sane name.
      const ext = EXT_BY_MIMETYPE[file.mimetype] || path.extname(file.originalname).toLowerCase();
      cb(null, `gig-${req.params.id}-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.mimetype)) {
      return cb(new Error('Only PNG, JPG, WEBP, or GIF images are allowed.'));
    }
    cb(null, true);
  },
});

// Fiverr allows up to 5 tags, each up to 20 characters. Returns
// { tags: string[], error: string|null } — error is a ready-to-show message.
function validateTags(tagsStr) {
  if (!tagsStr) return { tags: [], error: null };
  const tags = tagsStr
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  if (tags.length > MAX_TAGS) {
    return { tags, error: `Fiverr allows a maximum of ${MAX_TAGS} tags — you have ${tags.length}.` };
  }
  const tooLong = tags.filter((t) => t.length > MAX_TAG_LENGTH);
  if (tooLong.length) {
    return {
      tags,
      error: `Tags can't be longer than ${MAX_TAG_LENGTH} characters (Fiverr's limit): ${tooLong.join(', ')}`,
    };
  }
  return { tags, error: null };
}

function getLatestVersion(gigId) {
  return db
    .prepare('SELECT * FROM gig_versions WHERE gig_id = ? ORDER BY pasted_at DESC, id DESC LIMIT 1')
    .get(gigId);
}

function getSnapshots(gigId, limit = 8) {
  return db
    .prepare('SELECT * FROM metric_snapshots WHERE gig_id = ? ORDER BY date DESC LIMIT ?')
    .all(gigId, limit);
}

function getGigOrThrow(id) {
  const gig = db.prepare('SELECT * FROM gigs WHERE id = ?').get(id);
  if (!gig) throw new HttpError(404, 'Gig not found.');
  return gig;
}

router.get('/new', (req, res) => {
  res.render('gig-new', { error: req.query.error });
});

router.post('/', (req, res) => {
  const { title, category, url, target_keywords, description, tags, basic_price, standard_price, premium_price } =
    req.body;

  if (!title || !description) {
    return res.redirect('/gigs/new?error=' + encodeURIComponent('Title and description are required.'));
  }

  const tagsCheck = validateTags(tags);
  if (tagsCheck.error) {
    return res.redirect('/gigs/new?error=' + encodeURIComponent(tagsCheck.error));
  }

  const insertGig = db.prepare(
    'INSERT INTO gigs (title, category, url, target_keywords) VALUES (?, ?, ?, ?)'
  );
  const result = insertGig.run(title, category || null, url || null, target_keywords || null);
  const gigId = result.lastInsertRowid;

  const pricing = {
    basic: basic_price || null,
    standard: standard_price || null,
    premium: premium_price || null,
  };

  db.prepare(
    'INSERT INTO gig_versions (gig_id, title, description, tags, pricing_json) VALUES (?, ?, ?, ?, ?)'
  ).run(gigId, title, description, tags || null, JSON.stringify(pricing));

  res.redirect(`/gigs/${gigId}`);
});

router.post('/import', upload.single('csv'), (req, res) => {
  if (!req.file) {
    return res.redirect('/gigs/new?error=' + encodeURIComponent('Choose a CSV file to import.'));
  }

  let records;
  try {
    records = parse(req.file.buffer.toString('utf8'), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
  } catch (err) {
    return res.redirect(
      '/gigs/new?error=' + encodeURIComponent(`Could not parse that CSV: ${err.message}`)
    );
  }

  if (!records.length || !records[0].title) {
    return res.redirect(
      '/gigs/new?error=' + encodeURIComponent('CSV must include at least a "title" column with data.')
    );
  }

  const insertGig = db.prepare(
    'INSERT INTO gigs (title, category, url, target_keywords) VALUES (?, ?, ?, ?)'
  );
  const insertVersion = db.prepare(
    'INSERT INTO gig_versions (gig_id, title, description, tags, pricing_json) VALUES (?, ?, ?, ?, ?)'
  );

  const importMany = db.transaction((rows) => {
    for (const row of rows) {
      const result = insertGig.run(row.title, row.category || null, row.url || null, row.target_keywords || null);
      const gigId = result.lastInsertRowid;
      const pricing = {
        basic: row.basic_price || null,
        standard: row.standard_price || null,
        premium: row.premium_price || null,
      };
      insertVersion.run(gigId, row.title, row.description || '', row.tags || null, JSON.stringify(pricing));
    }
  });

  try {
    importMany(records);
  } catch (err) {
    return res.redirect('/gigs/new?error=' + encodeURIComponent(`Import failed: ${err.message}`));
  }

  res.redirect('/');
});

router.get('/:id', (req, res) => {
  const gig = getGigOrThrow(req.params.id);

  const version = getLatestVersion(gig.id);
  const versions = db
    .prepare('SELECT * FROM gig_versions WHERE gig_id = ? ORDER BY pasted_at DESC, id DESC')
    .all(gig.id);
  const snapshots = getSnapshots(gig.id);
  const reports = db
    .prepare("SELECT * FROM ai_reports WHERE gig_id = ? AND type = 'gig_analysis' ORDER BY created_at DESC")
    .all(gig.id);
  const imageBriefs = db
    .prepare("SELECT * FROM ai_reports WHERE gig_id = ? AND type = 'image_brief' ORDER BY created_at DESC")
    .all(gig.id);
  const hasProfilePhoto = !!getSetting('profile_image_path');

  res.render('gig-detail', {
    gig,
    version,
    versions,
    snapshots,
    reports,
    imageBriefs,
    hasProfilePhoto,
    error: req.query.error,
  });
});

router.post('/:id/versions', (req, res) => {
  getGigOrThrow(req.params.id);
  const { title, description, tags, basic_price, standard_price, premium_price } = req.body;

  if (!title || !description) {
    return res.redirect(`/gigs/${req.params.id}?error=` + encodeURIComponent('Title and description are required.'));
  }

  const tagsCheck = validateTags(tags);
  if (tagsCheck.error) {
    return res.redirect(`/gigs/${req.params.id}?error=` + encodeURIComponent(tagsCheck.error));
  }

  const pricing = {
    basic: basic_price || null,
    standard: standard_price || null,
    premium: premium_price || null,
  };
  db.prepare(
    'INSERT INTO gig_versions (gig_id, title, description, tags, pricing_json) VALUES (?, ?, ?, ?, ?)'
  ).run(req.params.id, title, description, tags || null, JSON.stringify(pricing));
  res.redirect(`/gigs/${req.params.id}`);
});

router.post('/:id/snapshots', (req, res) => {
  getGigOrThrow(req.params.id);
  const {
    date,
    impressions,
    clicks,
    orders,
    conversion_rate,
    avg_response_time_mins,
    rating,
    order_completion_rate,
    on_time_delivery_rate,
    cancellations,
    keyword_positions,
  } = req.body;

  if (!date) {
    return res.redirect(`/gigs/${req.params.id}?error=` + encodeURIComponent('Date is required for a snapshot.'));
  }

  let keywordRankJson = null;
  if (keyword_positions) {
    const parsed = {};
    keyword_positions
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .forEach((line) => {
        const separatorIndex = line.indexOf(':');
        if (separatorIndex === -1) return;
        const kw = line.slice(0, separatorIndex).trim();
        const value = line.slice(separatorIndex + 1).trim();
        if (kw && value) parsed[kw] = value;
      });
    keywordRankJson = JSON.stringify(parsed);
  }

  db.prepare(
    `INSERT INTO metric_snapshots
      (gig_id, date, impressions, clicks, orders, conversion_rate, avg_response_time_mins, rating, order_completion_rate, on_time_delivery_rate, cancellations, keyword_rank_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    req.params.id,
    date,
    impressions || null,
    clicks || null,
    orders || null,
    conversion_rate || null,
    avg_response_time_mins || null,
    rating || null,
    order_completion_rate || null,
    on_time_delivery_rate || null,
    cancellations || null,
    keywordRankJson
  );

  res.redirect(`/gigs/${req.params.id}`);
});

router.post('/:id/image', (req, res, next) => {
  imageUpload.single('gig_image')(req, res, (err) => {
    if (err) return res.redirect(`/gigs/${req.params.id}?error=` + encodeURIComponent(err.message));
    next();
  });
}, (req, res) => {
  getGigOrThrow(req.params.id);
  if (!req.file) {
    return res.redirect(`/gigs/${req.params.id}?error=` + encodeURIComponent('Choose an image file to upload.'));
  }
  db.prepare('UPDATE gigs SET image_path = ? WHERE id = ?').run(`/uploads/${req.file.filename}`, req.params.id);
  res.redirect(`/gigs/${req.params.id}`);
});

// AI-generated image (OpenAI) — JSON API, called via fetch from the client.
// Claude itself can't generate images, so this is a separate provider.
router.post(
  '/:id/image/generate',
  asyncHandler(async (req, res) => {
    const gig = getGigOrThrow(req.params.id);
    const { prompt, use_profile_photo } = req.body;

    if (!prompt || !prompt.trim()) {
      return res.status(400).json({ error: 'Describe the image you want generated first.' });
    }

    let referenceImage = null;
    if (use_profile_photo) {
      referenceImage = readImageFile(getSetting('profile_image_path'));
    }

    let buffer;
    try {
      buffer = await generateGigImage(prompt.trim(), referenceImage);
    } catch (err) {
      return res.status(502).json({ error: err.message });
    }

    const filename = `gig-${gig.id}-${Date.now()}.png`;
    fs.writeFileSync(path.join(__dirname, '..', 'data', 'uploads', filename), buffer);
    const imagePath = `/uploads/${filename}`;
    db.prepare('UPDATE gigs SET image_path = ? WHERE id = ?').run(imagePath, gig.id);

    res.json({ imagePath });
  })
);

router.post(
  '/:id/analyze',
  asyncHandler(async (req, res) => {
    const gig = getGigOrThrow(req.params.id);
    const version = getLatestVersion(gig.id);
    if (!version) {
      return res.redirect(`/gigs/${gig.id}?error=` + encodeURIComponent('Add gig content before analyzing.'));
    }

    const snapshots = getSnapshots(gig.id);
    const imageBlock = buildImageBlock(gig);
    const { system, user } = gigAnalysisPrompt(gig, version, snapshots, imageBlock);

    try {
      const contentMd = await askClaude(system, user);
      db.prepare("INSERT INTO ai_reports (gig_id, type, content_md) VALUES (?, 'gig_analysis', ?)").run(
        gig.id,
        contentMd
      );
    } catch (err) {
      return res.redirect(`/gigs/${gig.id}?error=` + encodeURIComponent(err.message));
    }

    res.redirect(`/gigs/${gig.id}`);
  })
);

router.post(
  '/:id/analyze/stream',
  asyncHandler(async (req, res) => {
    const gig = getGigOrThrow(req.params.id);
    const version = getLatestVersion(gig.id);

    res.setHeader('Content-Type', 'text/event-stream');
    if (!version) {
      sseWrite(res, 'error', { message: 'Add gig content before analyzing.' });
      return res.end();
    }

    const snapshots = getSnapshots(gig.id);
    const imageBlock = buildImageBlock(gig);
    const { system, user } = gigAnalysisPrompt(gig, version, snapshots, imageBlock);

    await streamReportToClient(res, system, user, (contentMd) => {
      const result = db
        .prepare("INSERT INTO ai_reports (gig_id, type, content_md) VALUES (?, 'gig_analysis', ?)")
        .run(gig.id, contentMd);
      const saved = db.prepare('SELECT * FROM ai_reports WHERE id = ?').get(result.lastInsertRowid);
      return { createdAt: saved.created_at };
    });
  })
);

router.post(
  '/:id/image-brief/stream',
  asyncHandler(async (req, res) => {
    const gig = getGigOrThrow(req.params.id);
    const version = getLatestVersion(gig.id);

    res.setHeader('Content-Type', 'text/event-stream');
    if (!version) {
      sseWrite(res, 'error', { message: 'Add gig content before generating an image brief.' });
      return res.end();
    }

    const imageBlock = buildImageBlock(gig);
    const { system, user } = imageBriefPrompt(gig, version, imageBlock);

    await streamReportToClient(res, system, user, (contentMd) => {
      const result = db
        .prepare("INSERT INTO ai_reports (gig_id, type, content_md) VALUES (?, 'image_brief', ?)")
        .run(gig.id, contentMd);
      const saved = db.prepare('SELECT * FROM ai_reports WHERE id = ?').get(result.lastInsertRowid);
      return { createdAt: saved.created_at };
    });
  })
);

module.exports = router;
