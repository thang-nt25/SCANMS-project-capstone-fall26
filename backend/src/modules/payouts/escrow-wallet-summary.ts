import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';

/** Reconstruct the same total income wallet before/after each individual event. */
export async function escrowWalletBalances(db: PrismaService, collaboratorId: string, eventIds: string[]) {
  if (!eventIds.length) return {};
  const rows = await db.$queryRaw<Array<{ id: string; before: string; after: string }>>(Prisma.sql`
    WITH owner AS (SELECT * FROM wallets WHERE collaborator_id = ${collaboratorId}::uuid),
    events AS (
      SELECT l.id::text, l.created_at, l.balance_bucket::text AS bucket, l.amount,
        l.balance_before, l.balance_after, l.reference_id::text AS reference,
        l.transaction_type::text AS kind
      FROM financial_ledgers l JOIN owner w ON w.id = l.wallet_id
      WHERE l.balance_bucket IN ('AVAILABLE', 'PENDING')
      UNION ALL
      SELECT a.id::text, a.created_at, 'DEAL', (a.details->>'amount')::numeric,
        (a.details->>'balanceBefore')::numeric, (a.details->>'balanceAfter')::numeric,
        a.details->>'commissionId', a.details->>'kind'
      FROM audit_logs a WHERE a.user_id = ${collaboratorId}::uuid
        AND a.action = 'CONDITIONAL_DEAL_MOVEMENT'
        AND a.details ?& ARRAY['amount', 'balanceBefore', 'balanceAfter']
    ), targets AS (
      SELECT * FROM events WHERE id IN (${Prisma.join(eventIds)})
    ), balances AS (
      SELECT t.id, t.amount, b.bucket,
        coalesce(
          (SELECT balance_after FROM events e WHERE e.bucket=b.bucket AND (e.created_at,e.id)<(t.created_at,t.id) ORDER BY created_at DESC,id DESC LIMIT 1),
          (SELECT balance_before FROM events e WHERE e.bucket=b.bucket AND (e.created_at,e.id)>=(t.created_at,t.id) ORDER BY created_at,id LIMIT 1), b.current_balance
        ) AS balance_before,
        coalesce(
          (SELECT balance_after FROM events e WHERE e.bucket=b.bucket AND (e.created_at,e.id)<=(t.created_at,t.id) ORDER BY created_at DESC,id DESC LIMIT 1),
          (SELECT balance_before FROM events e WHERE e.bucket=b.bucket AND (e.created_at,e.id)>(t.created_at,t.id) ORDER BY created_at,id LIMIT 1), b.current_balance
        ) AS balance_after
      FROM targets t CROSS JOIN owner w
      CROSS JOIN LATERAL (VALUES ('AVAILABLE', w.available_balance), ('PENDING', w.pending_balance), ('DEAL', w.conditional_deal_escrow_balance)) b(bucket,current_balance)
    ) SELECT id, sum(balance_before)::text AS before, sum(balance_after)::text AS after
    FROM balances GROUP BY id,amount
    HAVING sum(balance_after)-sum(balance_before)=amount
  `);
  return Object.fromEntries(rows.map(row => [row.id, { before: row.before, after: row.after }]));
}
