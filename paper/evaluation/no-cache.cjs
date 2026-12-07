// Test-only preload for a controlled cache ablation. Never use in production.
// cd server && PORT=5004 REDIS_URL=false RATE_LIMIT_GLOBAL=0 SCHEDULER_ENABLED=0 \
//   node -r ../paper/evaluation/no-cache.cjs index.js
const cache = require('../../server/services/cacheService');
cache.cached = async (_key, _ttl, loader) => loader();
console.log('EVALUATION ONLY: result caching bypassed');
