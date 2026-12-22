const { body, param, query } = require('express-validator');

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isoDate = (chain) => chain.matches(DATE).withMessage('Use YYYY-MM-DD').bail().isISO8601({ strict: true });
const id = (name) => param(name).isInt({ min: 1 }).toInt();
const text = (path, max) => body(path).optional({ nullable: true }).isString().trim().isLength({ max });
const STATUSES = ['working', 'under_repair', 'out_of_order', 'condemned'];
const labId = [id('labId')];

const equipmentFields = (create) => [
  create ? body('name').isString().trim().isLength({ min: 2, max: 200 })
    : body('name').optional().isString().trim().isLength({ min: 2, max: 200 }),
  text('category', 100), text('assetTag', 100), text('makeModel', 200), text('serialNumber', 100), text('notes', 2000),
  body('quantity').optional({ nullable: true }).isInt({ min: 0, max: 100000 }).toInt(),
  isoDate(body('purchaseDate').optional({ nullable: true })),
  body('cost').optional({ nullable: true }).isFloat({ min: 0, max: 1e10 }).toFloat(),
  body('status').optional().isIn(STATUSES),
];

module.exports = {
  labId,
  equipmentList: [...labId, query('status').optional().isIn(STATUSES)],
  equipmentCreate: [...labId, ...equipmentFields(true)],
  equipmentUpdate: [
    ...labId, id('equipmentId'), ...equipmentFields(false),
    body().custom((b) => ['name', 'category', 'assetTag', 'makeModel', 'serialNumber', 'quantity', 'purchaseDate', 'cost', 'status', 'notes']
      .some((k) => k in b)).withMessage('Nothing to change'),
  ],
  maintenanceList: [...labId, id('equipmentId')],
  maintenanceCreate: [
    ...labId, id('equipmentId'),
    body('maintenanceType').isIn(['preventive', 'corrective', 'calibration', 'inspection']),
    isoDate(body('performedOn').optional({ nullable: true })),
    isoDate(body('nextDueOn').optional({ nullable: true })),
    text('vendor', 200), text('notes', 2000),
    body('cost').optional({ nullable: true }).isFloat({ min: 0, max: 1e10 }).toFloat(),
    body('issueId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
    body('equipmentStatus').optional().isIn(['working', 'under_repair', 'out_of_order']),
    body().custom((b) => !b.nextDueOn || !b.performedOn || b.nextDueOn >= b.performedOn).withMessage('nextDueOn must not be before performedOn'),
  ],
  issueList: [...labId, query('open').optional().isBoolean().toBoolean()],
  issueCreate: [
    ...labId,
    body('title').isString().trim().isLength({ min: 3, max: 200 }),
    body('description').isString().trim().isLength({ min: 5, max: 5000 }),
    body('severity').isIn(['low', 'medium', 'high', 'critical']),
    body('equipmentId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
  ],
  stock: [
    ...labId,
    body('items').isArray({ min: 1, max: 200 }),
    body('items.*.consumableId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
    body('items.*.name').optional().isString().trim().isLength({ min: 1, max: 200 }),
    body('items.*.unit').optional({ nullable: true }).isString().trim().isLength({ max: 30 }),
    body('items.*.quantityInStock').isFloat({ min: 0, max: 1e9 }).toFloat(),
    body('items.*.reorderLevel').optional({ nullable: true }).isFloat({ min: 0, max: 1e9 }).toFloat(),
    body('items').custom((items) => items.every((i) => i.consumableId != null || (i.name && String(i.name).trim())))
      .withMessage('Each item needs consumableId (existing) or name (new)'),
  ],
  requestCreate: [
    ...labId,
    body('consumableId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
    body('itemName').optional().isString().trim().isLength({ min: 1, max: 200 }),
    body('quantity').isFloat({ gt: 0, max: 1e9 }).toFloat(),
    text('justification', 2000),
    body().custom((b) => b.consumableId != null || (b.itemName && String(b.itemName).trim())).withMessage('Send consumableId or itemName'),
  ],
  requestAction: [...labId, id('requestId')],
  bookings: [...labId, isoDate(query('date').optional())],
};
