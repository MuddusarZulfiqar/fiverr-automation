const express = require('express');
const multer = require('multer');
const path = require('path');
const { getSetting, setSetting } = require('../lib/settings');

const router = express.Router();

const EXT_BY_MIMETYPE = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const profileImageUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, path.join(__dirname, '..', 'data', 'uploads')),
    filename: (req, file, cb) => {
      const ext = EXT_BY_MIMETYPE[file.mimetype] || path.extname(file.originalname).toLowerCase();
      cb(null, `profile-${Date.now()}${ext}`);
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

router.get('/', (req, res) => {
  res.render('profile', {
    firstName: getSetting('profile_first_name'),
    lastName: getSetting('profile_last_name'),
    imagePath: getSetting('profile_image_path'),
    error: req.query.error,
  });
});

router.post(
  '/',
  (req, res, next) => {
    profileImageUpload.single('profile_image')(req, res, (err) => {
      if (err) return res.redirect('/profile?error=' + encodeURIComponent(err.message));
      next();
    });
  },
  (req, res) => {
    const { first_name, last_name } = req.body;
    setSetting('profile_first_name', (first_name || '').trim());
    setSetting('profile_last_name', (last_name || '').trim());
    if (req.file) {
      setSetting('profile_image_path', `/uploads/${req.file.filename}`);
    }
    res.redirect('/profile');
  }
);

module.exports = router;
