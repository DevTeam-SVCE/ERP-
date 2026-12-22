const { query } = require('express-validator');

module.exports = {
  year: [query('academicYear').optional().matches(/^20\d{2}-\d{2}$/).withMessage('Use an academic year like 2026-27')],
};
