function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const error = new Error('Request validation failed');
      error.isZodError = true;
      error.issues = result.error.issues;
      return next(error);
    }
    req[source] = result.data;
    next();
  };
}

module.exports = { validate };
