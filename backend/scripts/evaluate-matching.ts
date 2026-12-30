/**
 * Read-only Offline Temporal Evaluation Script for SCANMS KOL Matching (WSM_UNIFIED_V5).
 *
 * Splits the 365-day order window into:
 *   - Train window (first 9 months) -> used to compute rankings (no future leakage)
 *   - Test window (last 3 months)   -> ground truth clean orders & revenue per (product, KOL)
 *
 * Compares 3 rankers on the same product set:
 *   1. Random baseline (expected Precision@5 / NDCG@5)
 *   2. Follower-only baseline (naive sorting by total follower count)
 *   3. SCANMS WSM_UNIFIED_V5
 *
 * Run:
 *   cd backend && npx ts-node --transpile-only scripts/evaluate-matching.ts
 */
import 'dotenv/config';
import { PrismaClient, UserRole } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { sampleRankCorrelation } from 'simple-statistics';
import {
  bayesianConversion,
  computeBm25Scores,
  dynamicConversionScale,
  gaussianPriceFit,
  rankMatchingCohort,
  resolveLogPriceSigma,
  resolveMatchingWeights,
  smoothedTrustScore,
  timeDecay,
} from '../src/modules/ai/matching-ranking.policy';

function dcgAtK(relevances: number[], k: number): number {
  return relevances.slice(0, k).reduce((sum, rel, i) => sum + (rel > 0 ? Math.log2(1 + rel) / Math.log2(i + 2) : 0), 0);
}

function ndcgAtK(predictedOrderIds: string[], truthRevenue: Map<string, number>, k: number): number {
  const idealRels = [...truthRevenue.values()].sort((a, b) => b - a);
  const idcg = dcgAtK(idealRels, k);
  if (idcg <= 0) return 0;
  const predRels = predictedOrderIds.map((id) => truthRevenue.get(id) ?? 0);
  return dcgAtK(predRels, k) / idcg;
}

function precisionAtK(predictedOrderIds: string[], truthRevenue: Map<string, number>, k: number): number {
  const top = predictedOrderIds.slice(0, k);
  if (!top.length) return 0;
  const hits = top.filter((id) => (truthRevenue.get(id) ?? 0) > 0).length;
  return hits / k;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is missing in backend/.env');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

  try {
    const now = new Date();
    const start = new Date(now.getTime() - 365 * 86400000);
    const split = new Date(start.getTime() + 270 * 86400000); // 9 months train / 3 months test

    const creators = await prisma.user.findMany({
      where: {
        role: UserRole.COLLABORATOR,
        isActive: true,
        isDeleted: false,
        collaboratorProfile: { is: { kycStatus: 'VERIFIED' } },
      },
      select: {
        id: true,
        fullName: true,
        collaboratorProfile: { select: { bio: true, dealViolationCount: true } },
        socialChannels: { select: { followerCount: true } },
      },
    });
    const ids = creators.map((c) => c.id);
    if (ids.length < 5) {
      console.log('Not enough verified collaborators for evaluation:', ids.length);
      return;
    }

    const orders = await prisma.order.findMany({
      where: {
        status: { in: ['DELIVERED', 'COMPLETED', 'RETURNED'] },
        createdAt: { gte: start },
      },
      select: {
        id: true,
        createdAt: true,
        status: true,
        attributedCollaboratorId: true,
        orderItems: {
          select: {
            productId: true,
            quantity: true,
            unitPrice: true,
            referralLink: { select: { collaboratorId: true } },
            product: { select: { id: true, title: true, categoryName: true, price: true } },
          },
        },
      },
    });

    const clicksTrain = await prisma.clickTrafficLog.groupBy({
      by: ['collaboratorId'],
      where: {
        collaboratorId: { in: ids },
        isValid: true,
        isUnique: true,
        createdAt: { gte: start, lt: split },
      },
      _count: { _all: true },
    });

    const clickMap = new Map(clicksTrain.map((r) => [r.collaboratorId, r._count._all]));
    const trainStats = new Map(
      ids.map((id) => [
        id,
        { delivered: 0, refunded: 0, linkOrders: 0, revenue: 0, units: 0, titles: [] as string[] },
      ]),
    );
    const trainPrices: number[] = [];
    const testProductTruth = new Map<string, { meta: { title: string; categoryName: string; price: number }; byKol: Map<string, number> }>();

    for (const order of orders) {
      const refunded = order.status === 'RETURNED';
      const isTest = order.createdAt >= split;
      for (const item of order.orderItems) {
        const kolId = item.referralLink?.collaboratorId || order.attributedCollaboratorId;
        if (!kolId || !trainStats.has(kolId)) continue;
        const amount = Math.max(0, Number(item.unitPrice) * item.quantity);
        if (isTest) {
          if (refunded || amount <= 0) continue;
          const pId = item.productId;
          const entry = testProductTruth.get(pId) ?? {
            meta: {
              title: item.product?.title || pId,
              categoryName: item.product?.categoryName || '',
              price: Number(item.product?.price || item.unitPrice),
            },
            byKol: new Map<string, number>(),
          };
          entry.byKol.set(kolId, (entry.byKol.get(kolId) ?? 0) + amount);
          testProductTruth.set(pId, entry);
        } else {
          const st = trainStats.get(kolId)!;
          st.delivered++;
          if (refunded) st.refunded++;
          else {
            if (item.referralLink?.collaboratorId) st.linkOrders++;
            st.revenue += amount;
            st.units += Math.max(0, item.quantity);
            if (item.product?.title) st.titles.push(item.product.title);
            if (Number(item.unitPrice) > 0) trainPrices.push(Number(item.unitPrice));
          }
        }
      }
    }

    const totalClicks = [...clickMap.values()].reduce((a, b) => a + b, 0);
    const totalLinkOrders = [...trainStats.values()].reduce((s, r) => s + Math.min(r.linkOrders, clickMap.get('') ?? r.linkOrders), 0);
    const prior = (totalLinkOrders + 0.03 * 50) / (totalClicks + 50);
    const priceSigma = resolveLogPriceSigma(trainPrices).value;
    const preRLows = ids
      .map((id) => {
        const c = clickMap.get(id) ?? 0;
        if (c < 10) return 0;
        return bayesianConversion(trainStats.get(id)!.linkOrders, c, prior).conservativeRate;
      })
      .filter((v) => v > 0);
    const convScale = dynamicConversionScale(preRLows).value;
    const weights = resolveMatchingWeights('BALANCED');
    const followerRank = [...creators]
      .sort(
        (a, b) =>
          b.socialChannels.reduce((s, ch) => s + ch.followerCount, 0) -
          a.socialChannels.reduce((s, ch) => s + ch.followerCount, 0),
      )
      .map((c) => c.id);

    const k = Math.min(5, ids.length);
    const metrics = {
      model: { p: [] as number[], ndcg: [] as number[], rho: [] as number[] },
      follower: { p: [] as number[], ndcg: [] as number[], rho: [] as number[] },
      randomP: [] as number[],
    };

    for (const [, product] of testProductTruth) {
      if (product.byKol.size < 1) continue;
      const qText = `${product.meta.title} ${product.meta.categoryName}`;
      const bm25 = computeBm25Scores(
        qText,
        creators.map((c) => ({
          id: c.id,
          text: `${c.collaboratorProfile?.bio || ''} ${trainStats.get(c.id)!.titles.join(' ')}`,
        })),
      );
      const axes = creators.map((c) => {
        const st = trainStats.get(c.id)!;
        const avgPrice = st.units > 0 ? st.revenue / st.units : 0;
        const cr = bayesianConversion(st.linkOrders, clickMap.get(c.id) ?? 0, prior, {
          priorClicks: 50,
          conversionScale: convScale,
        }).score;
        const pf = avgPrice > 0 && product.meta.price > 0 ? gaussianPriceFit(product.meta.price, avgPrice, priceSigma) : 0;
        const tr = smoothedTrustScore({
          delivered: st.delivered,
          refunded: st.refunded,
          sampleDue: 0,
          sampleOnTime: 0,
          fraudPenalty: 0,
          dealViolations: c.collaboratorProfile?.dealViolationCount ?? 0,
        });
        return {
          categoryScore: bm25.get(c.id) ?? 0,
          conversionRateScore: cr,
          priceFitScore: pf,
          tierAndSocialScore: 0,
          trustAndReliabilityScore: tr,
        };
      });
      const ranked = rankMatchingCohort(axes, weights);
      const modelOrder = creators
        .map((c, i) => ({ id: c.id, score: ranked[i].calculation.rawScore }))
        .sort((a, b) => b.score - a.score);
      const modelIds = modelOrder.map((x) => x.id);
      const truthVec = creators.map((c) => product.byKol.get(c.id) ?? 0);
      const modelVec = ranked.map((r) => r.calculation.rawScore);
      const followerVec = creators.map((c) => c.socialChannels.reduce((s, ch) => s + ch.followerCount, 0));

      metrics.model.p.push(precisionAtK(modelIds, product.byKol, k));
      metrics.model.ndcg.push(ndcgAtK(modelIds, product.byKol, k));
      metrics.follower.p.push(precisionAtK(followerRank, product.byKol, k));
      metrics.follower.ndcg.push(ndcgAtK(followerRank, product.byKol, k));
      metrics.randomP.push(product.byKol.size / ids.length);
      if (truthVec.some((v) => v > 0) && truthVec.some((v) => v === 0)) {
        const rm = sampleRankCorrelation(modelVec, truthVec);
        const rf = sampleRankCorrelation(followerVec, truthVec);
        if (Number.isFinite(rm)) metrics.model.rho.push(rm);
        if (Number.isFinite(rf)) metrics.follower.rho.push(rf);
      }
      // silence unused import warning
      void timeDecay;
    }

    const avg = (xs: number[]) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(4) : 'N/A');
    console.log('\n=== SCANMS Offline Temporal Evaluation (9m train -> 3m test) ===');
    console.log(`Products evaluated: ${metrics.model.p.length} | Verified KOLs: ${ids.length} | K=${k}`);
    console.log(`Dynamic priceSigma: ${priceSigma.toFixed(3)} | Dynamic convScale S: ${(convScale * 100).toFixed(2)}%`);
    console.log('---------------------------------------------------------------');
    console.log(`Random baseline   | Precision@${k}: ${avg(metrics.randomP)}`);
    console.log(`Follower-only     | Precision@${k}: ${avg(metrics.follower.p)} | NDCG@${k}: ${avg(metrics.follower.ndcg)} | Spearman ρ: ${avg(metrics.follower.rho)}`);
    console.log(`WSM_UNIFIED_V5    | Precision@${k}: ${avg(metrics.model.p)} | NDCG@${k}: ${avg(metrics.model.ndcg)} | Spearman ρ: ${avg(metrics.model.rho)}`);
    console.log('---------------------------------------------------------------');
    if (metrics.model.p.length < 5) {
      console.log('Note: Sample size is small (< 5 products across train/test split). Treat as smoke/backtest check, not commercial benchmark.');
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
