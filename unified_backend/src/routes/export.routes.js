const express = require('express');
const exportController = require('../controllers/exportController');
const { authenticate, requireAdmin } = require('../middleware/authenticate');

const router = express.Router();

// Registry exports contain personal data (names, phones, emails): admin only.
// Previously this router had no authentication at all (BACKEND_PLAN §1, A1).
router.use(authenticate, requireAdmin);

// :entity is one of 'students' | 'faculty' | 'non-teaching-staff'
router.get('/:entity/preview', exportController.preview);
router.post('/:entity', exportController.exportData);

module.exports = router;
