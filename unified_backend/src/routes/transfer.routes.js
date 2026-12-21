const express = require('express');
const multer = require('multer');
const fileService = require('../services/fileService');
const transferController = require('../controllers/transferController');
const { authenticate, requireAdmin } = require('../middleware/authenticate');
const { validate } = require('../middleware/validate');
const { transferStudentRules } = require('../validators/transferValidator');
const { idParamRule } = require('../validators/studentValidator');

const router = express.Router();

// Admin-only feature — verified no HOD/faculty frontend calls this router.
router.use(authenticate, requireAdmin);

// A10: own folder, random name; downloaded via /api/files/transfers/:id.
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, fileService.folderPath('transfers')),
  filename: (req, file, cb) => cb(null, fileService.randomName('trf', file.originalname)),
});

const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png'];
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB, matches UI hint
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      return cb(new Error('Only PDF, JPG, or PNG files are supported'));
    }
    return cb(null, true);
  },
});

router.post(
  '/',
  upload.single('supportingDocument'),
  validate(transferStudentRules),
  transferController.transfer,
);
router.get('/', transferController.listAll);
router.get('/export', transferController.exportTransfers);
router.get('/:id/history', validate(idParamRule), transferController.history);

module.exports = router;
