import { existsSync } from "node:fs";

// `next` reads .env.local by itself. Scripts have to be told. Real variables win.
for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);
