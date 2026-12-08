/**
 * Global request logger middleware.
 * Attaches a listener to res 'finish' because the HTTP status code and total
 * response duration are only known once the response has been sent.
 */
module.exports = (req, res, next) => {
  const start = Date.now();

  res.on('finish', () => {
    const elapsedMs = Date.now() - start;
    console.log(`[${req.method}] [${req.originalUrl}] [${res.statusCode}] [${elapsedMs}ms]`);
  });

  next();
};
