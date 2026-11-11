# Breaksy developer documentation

This documentation describes the Breaksy Expo application and its Node.js API as represented by the local source tree. Use the sidebar to explore the application, API, database, and operations.

## Source layout

- `frontend/`: Expo Router application, shared UI, native and web clients.
- `backend-node/`: Node.js API and automated tests.
- `supabase/migrations/`: database migrations and security policies.

The repository contains configuration examples, but deployed configuration and database migration state may differ. Treat implementation descriptions as source-code documentation, not a guarantee that every feature is configured or verified in production. Never put passwords, API keys, or service-role credentials in client code or documentation.

## Reading this site

The API reference describes routes found in source; it is not a generated or validated OpenAPI specification. The documentation viewer uses the open-source Docsify project and loads its assets from a CDN. Serve this directory over HTTP to enable page loading and search.
