import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { z } from "zod";
import { BootstrapSchema, OrderSchema, ProductSchema, CooperationSchema, ConversationSchema } from "../src/types/contracts";
import { WalletSummarySchema } from "../src/features/wallets/wallet-contracts";
import { Sample } from "../src/features/samples/sample-contracts";
import { EscrowReport, EscrowMovements } from "../src/features/payouts/escrow-contract";
import { Creator } from "../src/features/cooperation/creator-directory";
import { Sponsorship, SponsorshipPricing } from "../src/features/shop/sponsorship-contract";
import { unwrapEnvelope } from "../src/services/api/client";

const require = createRequire(import.meta.url);
const env = require("../../backend/node_modules/dotenv").parse(readFileSync(new URL("../../frontend/.env", import.meta.url)));
const checks: { role: string; route: string; status: number; valid: boolean; issue?: string }[] = [];
async function main() {
  for (const role of ["CUSTOMER", "KOL", "SHOP", "MANAGER", "ADMIN"]) {
    const identifier = env[`VITE_DEMO_${role}_IDENTIFIER`], password = env[`VITE_DEMO_${role}_PASSWORD`];
    if (!identifier || !password) throw new Error(`Missing local acceptance account for ${role}`);
    const response = await fetch("https://scanms.io.vn/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier, password }), signal: AbortSignal.timeout(30000) });
    const token = z.object({ accessToken: z.string() }).parse(unwrapEnvelope(await response.json())).accessToken;
    async function check<T>(route: string, schema: z.ZodType<T>) {
      const response = await fetch(`https://scanms.io.vn/api${route}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30000) });
      const parsed = schema.safeParse(unwrapEnvelope(await response.json()));
      const record = { role, route, status: response.status, valid: response.ok && parsed.success, ...(!parsed.success ? { issue: parsed.error.issues.map(item => `${item.path.join(".")}: ${item.code}`).slice(0, 6).join("; ") } : {}) };
      checks.push(record); process.stdout.write(JSON.stringify(record) + "\n");
      return parsed.success ? parsed.data : undefined;
    }
    await check("/mobile/bootstrap", BootstrapSchema);
    if (["CUSTOMER", "KOL"].includes(role)) {
      await check("/customer/orders", z.object({ orders: z.array(OrderSchema), total: z.number() }));
      await check("/wallets/me", WalletSummarySchema);
      await check("/wallets/top-up-demo/availability", z.object({ available: z.literal(false) }));
    }
    await check("/chat/conversations", z.array(ConversationSchema));
    if (role === "KOL") {
      await check("/sample-requests/my", z.array(Sample));
      await check("/store-collaborators/my-invitations", z.array(CooperationSchema));
    }
    if (role === "SHOP") {
      await check("/products?page=1&limit=10", z.object({ items: z.array(ProductSchema) }));
      await check("/sample-requests/shop", z.array(Sample));
      await check("/chat/search-collaborators", z.array(Creator));
    }
    if (["SHOP", "MANAGER", "ADMIN"].includes(role)) {
      await check("/sponsored-placements?page=1", z.object({ items: z.array(Sponsorship), totalPages: z.number() }));
      await check("/sponsored-placements/pricing", SponsorshipPricing);
    }
    if (["MANAGER", "ADMIN"].includes(role)) {
      const report = await check("/admin/payouts/escrow?page=1", EscrowReport);
      if (report) for (const row of report.items) await check(`/admin/payouts/escrow/${row.id}/movements?page=1`, EscrowMovements);
    }
  }
  writeFileSync(new URL("../artifacts/mobile-domain-contracts-20261203.json", import.meta.url), JSON.stringify({ checkedAt: new Date().toISOString(), readOnly: true, checks }, null, 2));
  if (checks.some(check => !check.valid)) process.exitCode = 1;
}
void main().catch(error => { process.stderr.write(`Contract audit stopped: ${error instanceof Error ? error.name : "UnknownError"}\n`); process.exitCode = 1; });
