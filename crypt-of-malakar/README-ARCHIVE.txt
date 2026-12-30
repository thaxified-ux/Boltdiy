Crypt of Malakar — Full Game Source

This archive contains the current game source, public art/audio assets, tests, docs, and the workspace configuration needed to develop the game. It excludes installed dependencies, build outputs, caches, temporary exports, and generated screenshots.

Requirements: Node.js 24 and pnpm.

From this directory:
  pnpm install --filter @workspace/crypt-of-malakar...
  pnpm --filter @workspace/crypt-of-malakar run dev

Checks:
  pnpm --filter @workspace/crypt-of-malakar run typecheck
  pnpm --filter @workspace/crypt-of-malakar run test:fast

The game is a Vite/React TypeScript project at artifacts/crypt-of-malakar. The workspace API-client package is included under lib/api-client-react.
