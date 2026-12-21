const asyncHandler = require('../utils/asyncHandler');
const fileService = require('../services/fileService');

/** Streams a file the caller may see (404 otherwise). Never cached by shared caches. */
const download = (kind) => asyncHandler(async (req, res) => {
  const file = await fileService.open(req.principal, kind, req.params.id);
  const ascii = file.name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  res.setHeader('Content-Type', file.type);
  res.setHeader('Content-Disposition',
    `${file.inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name)}`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(file.fullPath);
});

module.exports = { download };
