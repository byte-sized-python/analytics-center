# Analytics Center

An internal tool for Byte-Sized Python leadership to view website analytics.

Homepage: https://stats.bytesizedpython.org

## Table of contents
- [About](#about)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Local development](#local-development)
  - [Install](#install)
  - [Environment](#environment)
  - [Run](#run)
  - [Build](#build)
- [Deployment](#deployment)
- [Configuration](#configuration)
- [Testing](#testing)
- [Contributing](#contributing)
- [Security](#security)
- [License](#license)
- [Maintainers](#maintainers)

## About
Analytics Center is an internal dashboard for Byte-Sized Python leadership to view and explore website analytics. It provides quick, privacy-respecting access to pageviews, traffic sources, content performance, and other metrics to inform decisions and teaching priorities.

## Features
- Overview dashboard with key metrics (visitors, pageviews, bounce).
- Time-range filtering and date comparison.
- Page- and section-level analytics.
- History tab: daily snapshots saved in Firestore, for looking back past the 31 days Vercel keeps.
- Feedback tab: anonymous ratings from Koda Live, Koda Studio and Koda Learn, with charts and CSV downloads. Each app saves to this project's Firestore, so set the same `FIREBASE_SERVICE_ACCOUNT` (the full service account JSON, on one line) in all four projects on Vercel. The daily job deletes feedback after 365 days.
- Public stats: `GET /api/public-stats` needs no sign-in and returns `{ "metrics": { ... } }` with only the totals switched on in the Settings tab. Every metric starts off.
- Lightweight frontend built with TypeScript.
- Designed for internal use and fast access.

## Tech stack
- Frontend: TypeScript (primary)
- Styling: CSS
- Small JavaScript utilities
- Build tooling: Node.js-based toolchain (see package.json)

(If the project includes backend or analytics ingestion code, add that here.)

## Prerequisites
- Node.js >= 18
- npm, pnpm, or yarn (follow repo's package manager preference)
- Access: internal analytics credentials or API keys (see Configuration)

## Local development

### Install
1. Clone the repository
   git clone https://github.com/byte-sized-python/analytics-center.git
2. Install dependencies
   - npm: npm install
   - pnpm: pnpm install
   - yarn: yarn install

### Environment
Create a .env file in the project root (or copy .env.example if present) and add required variables. Example variables (replace with actual keys/specs):
- ANALYTICS_API_URL=https://analytics.internal.api
- ANALYTICS_API_KEY=your-api-key
- NODE_ENV=development

Do not commit secrets to the repository. Use your organization’s secrets manager or internal guidelines for sharing credentials.

### Run
Start a development server with hot reloading:
- npm run dev
- pnpm dev
- yarn dev

Open http://localhost:3000 (or whatever the dev server reports) to view the dashboard.

### Build
To build production assets:
- npm run build
- pnpm build
- yarn build

Serve the build locally (if supported):
- npm run preview
- pnpm preview
- yarn preview

## Deployment
This project can be deployed to any static hosting or Node-capable host depending on how the app is served (Netlify, Vercel, a static file server, or internal hosting). Ensure production environment variables are set and that any analytics API endpoints are reachable from the deployed environment.

Suggested steps:
1. Build the production bundle (see Build).
2. Upload static assets to your hosting provider or push to the host's deployment pipeline.
3. Verify environment variables and API access in the production environment.

## Configuration
- Keep environment-specific config outside the repo (use secrets or env in CI).
- If using third-party analytics or self-hosted ingestion, confirm privacy and access policies before adding data sources.

## Testing
If tests exist:
- Run tests with:
  - npm test
  - pnpm test
  - yarn test

If there are no tests yet, add a short note encouraging tests be added for critical UI flows.

## Contributing
This repository is internal. If you have suggestions or fixes:
1. Create a feature branch from main.
2. Add clear commit messages.
3. Open a PR describing the change and any required configuration.
4. Add screenshots or short recordings for UI changes.
5. Ensure sensitive keys are not included.

Please run the linter and build locally before opening a PR.

## Security
If you discover a security vulnerability, please contact the maintainers directly (do not open a public issue). Provide reproduction steps and any relevant logs. Do not post secrets in the issue tracker.

## License
No license specified in this repository. Check with Byte-Sized Python leadership before reusing or publishing code externally.

## Maintainers
- Byte-Sized Python organization
- For questions: contact the project lead or engineering manager (add specific contact info here if desired)
