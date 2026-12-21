const asyncHandler = require('../utils/asyncHandler');
const slAuthService = require('../services/slAuth.service');

const SlAuthController = {
  // POST /api/hod/auth/login
  login: asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const result = await slAuthService.login(email, password, { ip: req.ip, userAgent: req.get('User-Agent') });
    return res.status(200).json({ success: true, message: 'Login successful', data: result });
  }),
};

module.exports = SlAuthController;
