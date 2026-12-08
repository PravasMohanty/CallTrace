function notFound(req, res) {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.originalUrl} was not found` }
  });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  if (error.isZodError) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: error.issues
      }
    });
  }

  const status = error.status || (error.code === 'SQLITE_CONSTRAINT' ? 409 : 500);
  const publicMessage = status >= 500 && process.env.NODE_ENV === 'production'
    ? 'An unexpected server error occurred'
    : error.message;

  res.status(status).json({
    success: false,
    error: {
      code: error.code || (status === 404 ? 'NOT_FOUND' : status === 409 ? 'CONFLICT' : 'INTERNAL_ERROR'),
      message: publicMessage
    }
  });
}

function httpError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

module.exports = { notFound, errorHandler, httpError };
