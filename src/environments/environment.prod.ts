/**
 * Production environment config. Defaults to a same-origin `/api` path
 * (reverse-proxied to the Spring Boot backend); override at build time by
 * editing this file or wiring a build-time env substitution if the deployment
 * needs a cross-origin backend.
 */
export const environment = {
  production: true,
  apiBaseUrl: '/api',
};
