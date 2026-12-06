// Read-only audit: no application boot, schedulers or balance mutations.
require('dotenv').config({ quiet: true });
const { Pool } = require('pg');
const userId = 'ccaa1895-81bf-4219-b9bc-965f69140d42';
async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1,
    connectionTimeoutMillis: 15000,
    ssl: /supabase|pooler|sslmode/.test(process.env.DATABASE_URL || '') ? { rejectUnauthorized: false } : undefined });
  const db = await pool.connect();
  try {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await db.query("SET LOCAL statement_timeout='20000ms'");
    const queries = {
      wallet: ['SELECT * FROM wallets WHERE collaborator_id=$1', [userId]],
      stores: ['SELECT sw.* FROM store_wallets sw JOIN wallets w ON w.id=sw.wallet_id WHERE w.collaborator_id=$1', [userId]],
      affected: [`SELECT c.*,o.external_order_sn,o.status AS order_status,o.store_id FROM commissions c JOIN orders o ON o.id=c.order_id WHERE c.collaborator_id=$1 AND (c.status='PENDING' OR o.external_order_sn IN ('DH-2026-5298839C','DH-2026-244A645D','DH-2026-3D110A95'))`, [userId]],
      evidence: [`SELECT l.* FROM financial_ledgers l JOIN commissions c ON c.id=l.reference_id JOIN orders o ON o.id=c.order_id WHERE c.collaborator_id=$1 AND o.external_order_sn IN ('DH-2026-5298839C','DH-2026-244A645D','DH-2026-6330B23E') ORDER BY l.created_at`, [userId]],
      pendingMismatches: [`SELECT w.id,w.collaborator_id,w.pending_balance,COALESCE(sum(COALESCE(c.base_commission_amount,c.commission_amount)) FILTER (WHERE c.status='PENDING'),0) AS expected_pending FROM wallets w LEFT JOIN commissions c ON c.collaborator_id=w.collaborator_id GROUP BY w.id HAVING w.pending_balance<>COALESCE(sum(COALESCE(c.base_commission_amount,c.commission_amount)) FILTER (WHERE c.status='PENDING'),0)`, []],
      due: [`SELECT c.id,o.external_order_sn,c.collaborator_id,c.base_commission_amount,c.available_at,o.status AS order_status FROM commissions c JOIN orders o ON o.id=c.order_id WHERE c.status='PENDING' AND c.available_at<=now() ORDER BY c.available_at`, []],
      corrections: ["SELECT id,action,details FROM audit_logs WHERE action='REPAIR_PENDING_REVERSAL_V1'", []],
      overReversals: [`SELECT c.id,c.collaborator_id,c.status,c.base_commission_amount,c.deal_bonus_amount,c.deal_bonus_status,o.external_order_sn,l.id AS ledger_id,l.amount,l.store_id,l.reference_type FROM commissions c JOIN orders o ON o.id=c.order_id JOIN financial_ledgers l ON l.reference_id=c.id WHERE l.balance_bucket='PENDING' AND l.transaction_type='REVERSAL' AND -l.amount>COALESCE(c.base_commission_amount,c.commission_amount) AND c.base_commission_amount>0`, []],
      otherMismatchEvidence: [`SELECT l.transaction_type,l.balance_bucket,l.reference_type,sum(l.amount) AS amount,count(*) FROM financial_ledgers l WHERE l.wallet_id='5cc34d05-5942-47b1-8c02-8b70338377e1' GROUP BY 1,2,3`, []],
      storeMismatches: [`SELECT w.id,w.pending_balance,coalesce(sum(sw.pending_balance),0) AS store_pending FROM wallets w LEFT JOIN store_wallets sw ON sw.wallet_id=w.id GROUP BY w.id HAVING w.pending_balance<>coalesce(sum(sw.pending_balance),0)`, []],
      otherSourceGap: [`SELECT count(*) AS ledger_count, count(c.id) AS matched_commissions, sum(l.amount) AS orphan_amount FROM financial_ledgers l LEFT JOIN commissions c ON c.id=l.reference_id WHERE l.wallet_id='5cc34d05-5942-47b1-8c02-8b70338377e1' AND l.balance_bucket='PENDING' AND c.id IS NULL`, []],
      invalidLedgerArithmetic: [`SELECT count(*) FROM financial_ledgers WHERE balance_before+amount<>balance_after OR (store_balance_before IS NOT NULL AND store_balance_before+amount<>store_balance_after)`, []],
      duplicateStandardReleases: [`SELECT reference_id,count(*) FROM financial_ledgers WHERE reference_type='COMMISSION' AND transaction_type='COMMISSION_APPROVED' AND balance_bucket='PENDING' GROUP BY reference_id HAVING count(*)>1`, []],
      releaseNotice: [`SELECT title,message,is_read,data FROM notifications WHERE user_id=$1 AND type='COMMISSION_APPROVED' AND data->>'commissionId'='e482e95b-736c-4d43-8779-85b8442f16a5'`, [userId]],
    };
    const result = {};
    for (const [key, [sql, values]] of Object.entries(queries)) result[key] = (await db.query(sql, values)).rows;
    await db.query('ROLLBACK');
    console.log(JSON.stringify(process.argv.includes('--summary') ? {
      wallet: result.wallet, pendingMismatches: result.pendingMismatches, due: result.due,
      storeMismatches: result.storeMismatches, invalidLedgerArithmetic: result.invalidLedgerArithmetic,
      duplicateStandardReleases: result.duplicateStandardReleases, otherSourceGap: result.otherSourceGap,
      releaseNotice: result.releaseNotice,
    } : result, null, 2));
  } finally { db.release(); await pool.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
