// Vercel sends every /api/... request here (see vercel.json).
import { handle } from '../lib/routes.js';

export default { fetch: (request) => handle(request) };
