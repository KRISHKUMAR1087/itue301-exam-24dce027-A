const NodeCache = require('node-cache');

// In-memory cache with 60-second Time-To-Live (TTL) for frequently read doctor listings.
//
// SCALING BREAKPOINT (3 instances behind a load balancer):
// node-cache stores entries inside a single Node process's RAM. With 3 instances,
// PATCH /doctors/:id only invalidates the cache on the instance that handled the PATCH,
// leaving the other 2 instances serving stale availability for up to 60 seconds.
// Replacement for stateless scaling: use a shared external cache such as Redis.
const cache = new NodeCache({ stdTTL: 60 });

module.exports = cache;
