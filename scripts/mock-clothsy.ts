import { startMock } from "../tests/mock-clothsy";

// Offline UI work: run this, then set CLOTHSY_BASE_URL to the printed address.
const mock = await startMock(Number(process.env.PORT ?? 4010), { renderMs: Number(process.env.RENDER_MS ?? 20_000), credits: 200, enforceLimits: true });
console.log(`Mock Clothsy API at ${mock.url}\nIt returns flat cards stamped MOCK. It does not do try-on.`);
