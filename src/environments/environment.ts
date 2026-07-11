/**
 * Development environment config. `apiBaseUrl` is the ONLY place the backend
 * origin is allowed to be spelled out — every HTTP client in `core/api/` reads
 * it from here (or from `environment.prod.ts` in a production build) instead
 * of hard-coding `http://localhost:8080`. See FRONTEND_ARCHITECTURE.md §3.
 */
export const environment = {
  production: false,
  apiBaseUrl: 'http://localhost:8080/api',
};
