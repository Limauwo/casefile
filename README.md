# CASEFILE

**CASEFILE** is an investigation-themed personal to-do list and productivity dashboard. Inspired by detective investigations, intelligence agency terminals, and classified documents, it transforms your daily tasks into an immersive case management system.

## Features

*   **Command Center**: A sleek, intelligence-terminal-styled dashboard providing a high-level overview of active cases, metrics, and recent system activity.
*   **Core Task Management**: Create, edit, and organize cases with priorities (Low, Medium, High, Critical) and statuses (Open, In Progress, Closed). Cases automatically receive a unique identifier (e.g., `CASE-042`).
*   **Case Dossiers**: Dedicated detail pages for each case, showing metadata, an isolated activity log, and case-specific evidence notes.
*   **Evidence Board**: A dedicated visual matrix for each case, with case-specific notes, draggable evidence routes, multiple parent evidence items, and simple field-note formatting.
*   **System Activity Log**: Automatically tracks and audits all creations, modifications, and deletions within the system securely.
*   **Persistent Storage**: Supabase Auth and PostgreSQL keep each user's cases, notes, and activity logs in sync across devices. If Supabase is not configured, the app clearly runs in local-only mode using `localStorage`.
*   **Investigation Search**: Contextual search functionality capable of securely scanning through case files and notes simultaneously.

## Tech Stack

*   **Framework**: [SvelteKit](https://kit.svelte.dev/)
*   **Language**: Svelte 4 / TypeScript
*   **Styling**: [Tailwind CSS](https://tailwindcss.com/)
*   **Icons**: [Lucide Svelte](https://lucide.dev/icons/)
*   **Backend & Database**: Supabase Auth and PostgreSQL with row-level security
*   **Local fallback**: Browser `localStorage` when Supabase environment variables are not configured

---

## Setup Instructions (From 0 to Final)

Follow these steps to initialize and run the CASEFILE terminal on your local machine.

### Prerequisites
*   [Node.js](https://nodejs.org/) (v18 or higher recommended)
*   npm (comes with Node.js)

### 1. Installation

Navigate into the project directory and install the necessary dependencies:

```bash
npm install
```
*(Note: This step is critical as it generates the `.svelte-kit` directory, which resolves all internal framework aliases like `$lib` and `$app` for TypeScript).*

### 2. Configure Supabase

1. Create a Supabase project and open its SQL Editor.
2. Run [`supabase/migrations/20261125100000_casefile_user_progress.sql`](./supabase/migrations/20261125100000_casefile_user_progress.sql).
3. Copy `.env.example` to `.env.local` and set `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` from the project's API settings.
4. For GitHub Pages deployments, add repository Actions secrets with those same names. The URL and anon/publishable key are public client configuration; database access is restricted by the migration's row-level security policies. Never use a Supabase service-role key in the browser or these secrets.

Users can create an account from the sign-in screen. If email confirmation is enabled in Supabase Auth, they must confirm their email before signing in. When a new account has no remote data, existing browser data is imported once.

### 3. Running the Development Server

Start the local SvelteKit Vite development server:

```bash
npm run dev
```

*   Open your browser and navigate to the local host address provided (typically `http://localhost:5173`).
*   The application operates strictly as a Single Page Application (SPA) with Server-Side Rendering (SSR) disabled to perfectly handle local browser storage without hydration errors.

### 4. Type Checking & Quality Assurance

To manually run the TypeScript compiler checks and verify that the codebase is structurally sound:

```bash
npm run check
```

### 5. Building for Production

To create an optimized, minified production build of the terminal:

```bash
npm run build
```

You can preview the built production app by running:
```bash
npm run preview
```

### GitHub Actions

The **Build** workflow runs on every push and pull request. It installs the locked dependencies with `npm ci`, runs `npm run check`, and creates the production build with `npm run build`. You can also start it manually from the repository's Actions tab.

---

## Project Architecture

Here is an overview of the key systems powering CASEFILE:

*   **`src/lib/store.ts`**: Manages Svelte state, the authentication lifecycle, Supabase reads/writes, and debounced data synchronization.
*   **`src/lib/storage.ts`**: Browser storage used as a local-only fallback and as the one-time source for importing existing data into a new account.
*   **`supabase/migrations/20261125100000_casefile_user_progress.sql`**: PostgreSQL tables, account ownership policies, and the atomic state-save function.
*   **`src/routes/+layout.svelte`**: The persistent shell. Contains the sidebar navigation, global search, and handles the `isInitialized` bootstrap sequence.
*   **`src/routes/+layout.ts`**: Contains `export const ssr = false;` to guarantee safe browser-only API usage.
*   **`src/routes/+page.svelte`**: The root dashboard (Command Center).
*   **`src/routes/investigations/open/+page.svelte`**: Dedicated list of open investigations.
*   **`src/routes/investigations/in-progress/[id]/+page.svelte`**: Dedicated investigation workspace with a case summary, activity timeline, and linked evidence.
*   **`src/routes/case/[id]/+page.svelte`**: The dynamic routing endpoint for individual Case Dossiers.
*   **`src/routes/evidence-board/+page.svelte`**: The case selector for dedicated evidence boards.
*   **`src/routes/evidence-board/[id]/+page.svelte`**: The case-specific matrix interface for pinned investigation notes.

## System Purge

To permanently delete all local cases, notes, and activity history and leave the system empty, click on **System Settings** in the bottom left of the navigation sidebar and execute a System Purge. **This cannot be undone.**
