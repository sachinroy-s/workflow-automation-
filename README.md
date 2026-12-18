# FlowAI — AI-Powered Workflow Automation Platform

FlowAI is a full-stack, visual workflow automation platform (similar in concept to n8n) built with React Flow, Node.js/Express, MongoDB, Redis/BullMQ, Socket.IO, and a multi-provider AI layer (OpenAI, Anthropic Claude, Gemini, and offline Mock Mode).

---

## Architecture

```mermaid
flowchart LR
  UI["React + React Flow UI (client)"] -->|REST / JWT| API["Express API Server (server)"]
  UI <-->|Socket.IO| API
  API -->|Read/Write| DB[(MongoDB)]
  API -->|Enqueue Jobs / Cron| Redis[(Redis / BullMQ)]
  Redis -->|Consume Jobs| Worker["BullMQ Worker Process (worker.js)"]
  Worker -->|Execute Nodes & AI| AI["AI Providers / HTTP / SMTP"]
  Worker -->|Pub/Sub Live Events| Redis
  Worker -->|Save Execution Logs| DB
```

---

## Quick Start (Docker)

1. Copy `.env.example` to `.env` and adjust secrets if desired:
   ```bash
   cp .env.example .env
   ```
2. Start all services (`mongo`, `redis`, `server`, `worker`, `client`):
   ```bash
   docker-compose up --build -d
   ```
3. Seed demo users, templates, and sample workflows:
   ```bash
   docker-compose exec server npm run seed
   ```
4. Open the app at `http://localhost:5173` (API runs on `http://localhost:5001`).

### Demo Accounts (created by seed script)
- **Demo User:** `demo@flowai.dev` / `DemoPass123!`
- **Admin User:** `admin@flowai.dev` / `AdminPass123!`

---

## Local Development (Without Full Docker)

1. Start MongoDB & Redis (`docker-compose up -d mongo redis` or local instances).
2. Install dependencies:
   ```bash
   npm install --prefix server
   npm install --prefix client
   ```
3. Seed the database:
   ```bash
   npm run seed --prefix server
   ```
4. Run the API server, BullMQ worker, and Vite dev server in separate terminals:
   ```bash
   npm run dev --prefix server
   npm run worker:dev --prefix server
   npm run dev --prefix client
   ```

---

## Running Tests

```bash
# Backend Jest + Supertest suite (11 suites)
npm test --prefix server

# Frontend Vitest suite
npm test --prefix client
```

---

## How to Add a New Node

FlowAI auto-discovers node plugins from `server/nodes/<category>/<name>.js` at startup. Adding a new node requires creating **one file**—no manual registration needed.

1. Create `server/nodes/actions/myCustomNode.js` (categories: `triggers`, `logic`, `data`, `actions`, `ai`, `notes`):

```js
module.exports = {
  type: 'my_custom_node',
  label: 'My Custom Node',
  category: 'actions',
  description: 'Transforms incoming items with custom logic.',
  ports: {
    inputs: ['main'],
    outputs: ['main'],
  },
  paramsSchema: [
    {
      name: 'prefix',
      label: 'Prefix',
      type: 'string',
      required: true,
      default: 'FLOW-',
      supportsExpressions: true,
    },
  ],
  async execute({ params, items, credentials, context }) {
    const inputItems = Array.isArray(items) ? items : [];
    return inputItems.map((item, idx) => {
      const resolved = context.resolveItemParams(params, item, idx);
      return {
        json: {
          ...(item.json || {}),
          tagged: `${resolved.prefix}${item.json?.id ?? idx}`,
        },
      };
    });
  },
};
```

2. Restart the server & worker. `GET /api/nodes` automatically exposes `my_custom_node` to the visual editor's palette and dynamic settings form.

---

## Screenshots

- `[Screenshot Placeholder: Visual Workflow Editor Canvas]` (`docs/screenshots/editor.png`)
- `[Screenshot Placeholder: Live Execution Detail & JSON Inspector]` (`docs/screenshots/execution-detail.png`)
- `[Screenshot Placeholder: Dashboard Metrics & 7-Day Chart]` (`docs/screenshots/dashboard.png`)
- `[Screenshot Placeholder: AI Workflow Generator Modal]` (`docs/screenshots/ai-generator.png`)
