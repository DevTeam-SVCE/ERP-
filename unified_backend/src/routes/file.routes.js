/**
 * Protected downloads (A10) — docs/api/files.md.
 *
 *   GET /api/files/meeting-documents/:id  creator, participant, admin, meeting's department
 *   GET /api/files/faculty-documents/:id  owner, HOD of owner's department, admin
 *   GET /api/files/transfers/:id          admin
 *
 * Authorization header or the httpOnly `token` cookie. Not allowed → 404.
 */

const express = require('express');
const { param } = require('express-validator');
const { access } = require('../middleware/access');
const { validate } = require('../middleware/validate');
const { download } = require('../controllers/fileController');

const router = express.Router();
const id = validate([param('id').isInt({ min: 1 }).toInt()]);

const ADMIN = ['admin', 'super_admin'];
const STAFF = ['faculty', 'hod', 'dean', 'principal', 'md', ...ADMIN];

router.get('/meeting-documents/:id', access({ roles: STAFF }), id, download('meeting-documents'));
router.get('/faculty-documents/:id', access({ roles: ['faculty', 'hod', ...ADMIN] }), id, download('faculty-documents'));
router.get('/transfers/:id', access({ roles: ADMIN }), id, download('transfers'));

module.exports = router;
module.exports.FILE_ROLES = STAFF;
