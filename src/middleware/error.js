export const notFound = (req, res) => res.status(404).json({ error: `No route for ${req.method} ${req.originalUrl}` });

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  const status = err.status || (err.name === 'ValidationError' ? 400 : 500);
  if (status >= 500 && !err.status) console.error(err);
  res.status(status).json({ error: status >= 500 && !err.status && process.env.NODE_ENV === 'production' ? 'Something went wrong.' : err.message });
}

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export const httpError = (status, message) => Object.assign(new Error(message), { status });
