/**
 * Requests engine routes (docs/api/requests.md). Mounted under
 * access({ roles: REQUEST_ROLES }); each route narrows it.
 *
 *   raise / own requests  → student (incl. CR), parent, faculty, lab technician
 *   inbox / decide        → approver roles; the request must be at the
 *                           caller's level and scope (else 409 / 404)
 *   read one              → requester, linked parent, current or past approver (else 404)
 */

const express = require('express');
const controller = require('../controllers/requestController');
const { access } = require('../middleware/access');
const { validate } = require('../middleware/validate');
const v = require('../validators/requestValidator');

const router = express.Router();

const RAISERS = ['student', 'parent', 'faculty', 'lab_technician'];
const APPROVERS = ['class_teacher', 'hod', 'faculty', 'dean', 'principal'];
const ANY_PARTY = [...new Set([...RAISERS, ...APPROVERS])];

router.get('/types', access({ roles: RAISERS }), controller.types);
router.get('/mine', access({ roles: RAISERS }), validate(v.mineQuery), controller.mine);
router.get('/inbox', access({ roles: APPROVERS }), validate(v.inboxQuery), controller.inbox);
router.post('/', access({ roles: RAISERS }), validate(v.createRules), controller.create);
router.get('/:id', access({ roles: ANY_PARTY }), validate(v.idParam), controller.getOne);
router.post('/:id/decision', access({ roles: APPROVERS }), validate(v.decisionRules), controller.decide);
router.post('/:id/cancel', access({ roles: RAISERS }), validate(v.idParam), controller.withdraw);
router.post('/:id/escalate', access({ roles: RAISERS }), validate(v.idParam), controller.escalate);

module.exports = router;
module.exports.REQUEST_ROLES = ANY_PARTY;
