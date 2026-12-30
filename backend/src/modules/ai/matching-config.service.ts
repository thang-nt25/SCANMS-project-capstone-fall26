import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { UserRole } from '@prisma/client';
import { managedStoreWhere } from '../../common/policies/store-access.policy';
import {
  CAMPAIGN_PRESETS,
  DEFAULT_FORMULA_PARAMS,
  POTENTIAL_PRESETS,
  reachBands,
  resolveFormulaParams,
  WEIGHT_KEYS,
  type CampaignGoal,
  type FormulaParams,
  type MatchingWeights,
} from './matching-ranking.policy';

export type MatchingConfig = {
  performance: number[][];
  potential: number[][];
  bands: number[][];
  formula?: Partial<FormulaParams>;
  byStore?: Record<string, Partial<Omit<MatchingConfig, 'byStore'>>>;
};

type Version = { revision: number; config: MatchingConfig };
const goals = Object.keys(CAMPAIGN_PRESETS) as CampaignGoal[];
let from = 0, score = 0;

export const defaults: MatchingConfig = {
  performance: goals.map(g => CAMPAIGN_PRESETS[g].map(x => Math.round(x * 100))),
  potential: goals.map(g => [...POTENTIAL_PRESETS[g]]),
  bands: reachBands.map(([end, step]) => {
    score += (end - from) / step;
    from = end;
    return [end, score];
  }),
  formula: { ...DEFAULT_FORMULA_PARAMS },
};

/** Merge optional per-store overrides on top of the global config cleanly. */
export function resolveEffectiveConfig(
  config: MatchingConfig,
  storeId?: string | null,
): MatchingConfig & { formula: FormulaParams } {
  const storeOverride = storeId ? config.byStore?.[storeId] : undefined;
  return {
    performance: storeOverride?.performance ?? config.performance,
    potential: storeOverride?.potential ?? config.potential,
    bands: storeOverride?.bands ?? config.bands,
    formula: resolveFormulaParams({
      ...config.formula,
      ...storeOverride?.formula,
    }),
  };
}

export function configWeights(config: MatchingConfig, goal: CampaignGoal = 'BALANCED', cold = false) {
  const i = goals.indexOf(goal);
  if (cold) {
    return Object.fromEntries(WEIGHT_KEYS.map((key, j) => [key, j === 0 ? 1 : 0])) as MatchingWeights;
  }
  const [semantic, conversion, priceFit, social] = config.performance[i];
  // Fold any legacy social/trust weights onto active 3 axes cleanly so sum always equals 100%.
  const sem = semantic + social;
  const activeSum = sem + conversion + priceFit;
  const values =
    activeSum > 0
      ? [sem / activeSum, conversion / activeSum, priceFit / activeSum, 0, 0]
      : [0.4, 0.45, 0.15, 0, 0];
  return Object.fromEntries(WEIGHT_KEYS.map((key, j) => [key, values[j]])) as MatchingWeights;
}

export function configBands(config: MatchingConfig): [number, number][] {
  return config.bands.map(([end, max], i) => {
    const [start, min] = config.bands[i - 1] ?? [0, 0];
    return [end, (end - start) / (max - min)];
  });
}

export function validateConfig(input: Version): Version {
  const config = input?.config;
  if (!config || !Number.isSafeInteger(input.revision) || input.revision < 0)
    throw new BadRequestException('Thiếu phiên bản cấu hình.');
  for (const [rows, size] of [[config.performance, 5], [config.potential, 3]] as const) {
    if (!Array.isArray(rows) || rows.length !== goals.length || rows.some(row =>
      !Array.isArray(row) || row.length !== size || row.some(x => !Number.isInteger(x) || x < 0 || x > 100)
      || row.reduce((sum, n) => sum + n, 0) !== 100))
      throw new BadRequestException('Mỗi mục tiêu cần đủ trọng số nguyên và tổng bằng 100%.');
  }
  const bands = config.bands;
  if (!Array.isArray(bands) || ![defaults.bands.length, 9].includes(bands.length) || bands.some((row, i) =>
    !Array.isArray(row) || row.length !== 2 || !row.every(Number.isSafeInteger)
    || row[0] <= (bands[i - 1]?.[0] ?? 0) || row[0] > 999999999999
    || row[1] <= (bands[i - 1]?.[1] ?? 0)) || bands[bands.length - 1][1] !== 100)
    throw new BadRequestException('Mốc theo dõi và điểm phải tăng dần, kết thúc ở 100 điểm.');

  const formula = config.formula ? resolveFormulaParams(config.formula) : { ...DEFAULT_FORMULA_PARAMS };
  const byStore =
    config.byStore && typeof config.byStore === 'object' && !Array.isArray(config.byStore)
      ? config.byStore
      : undefined;

  return {
    revision: input.revision,
    config: {
      performance: config.performance,
      potential: config.potential,
      bands,
      formula,
      ...(byStore ? { byStore } : {}),
    },
  };
}

@Injectable()
export class MatchingConfigService {
  constructor(private readonly db: PrismaService) {}

  async current(): Promise<Version> {
    const [row] = await this.db.$queryRaw<Version[]>`SELECT revision, config FROM matching_config_versions ORDER BY revision DESC LIMIT 1`;
    if (!row) return { revision: 0, config: defaults };
    const cfg = row.config;
    const isLegacyPolicy =
      cfg?.formula?.usePureTopsis === true ||
      cfg?.formula?.industryWeightCap === 0.65 ||
      (Array.isArray(cfg?.performance) &&
        cfg.performance.some((r) => (r?.[3] ?? 0) > 0 || (r?.[4] ?? 0) > 0));
    if (isLegacyPolicy) {
      return {
        revision: row.revision,
        config: {
          ...defaults,
          byStore: cfg.byStore,
          formula: {
            ...defaults.formula,
            halfLifeDays: cfg.formula?.halfLifeDays ?? defaults.formula!.halfLifeDays,
            useEntropyWeights: false,
            usePureTopsis: false,
          },
        },
      };
    }
    return row;
  }

  history() {
    return this.db.$queryRaw`SELECT v.revision,v.config,v.created_at AS "createdAt",u.full_name AS editor,
      prev.config AS previous FROM matching_config_versions v
      LEFT JOIN users u ON u.id=v.editor_id LEFT JOIN matching_config_versions prev ON prev.revision=v.revision-1
      ORDER BY v.revision DESC LIMIT 50`;
  }

  async saveStorePreset(
    storeId: string,
    payload: { mode: 'PERFORMANCE' | 'COLD_START'; goal: CampaignGoal; weights: MatchingWeights },
    editor: string,
    role: string,
  ) {
    if (role !== UserRole.SYSTEM_ADMIN) {
      const owned = await this.db.store.findFirst({
        where: { ...managedStoreWhere(editor), id: storeId },
        select: { id: true },
      });
      if (!owned) throw new ForbiddenException('Chỉ được lưu trọng số mặc định cho cửa hàng của mình.');
    }
    const goalIndex = goals.indexOf(payload.goal);
    if (goalIndex < 0) throw new BadRequestException('Mục tiêu đối sánh không hợp lệ.');
    const cur = await this.current();
    const existingStore = cur.config.byStore?.[storeId] ?? {};
    let nextPerformance = existingStore.performance
      ? existingStore.performance.map(row => [...row])
      : cur.config.performance.map(row => [...row]);
    let nextPotential = existingStore.potential
      ? existingStore.potential.map(row => [...row])
      : cur.config.potential.map(row => [...row]);

    if (payload.mode === 'COLD_START') {
      const total = payload.weights.semantic + payload.weights.social + payload.weights.trust;
      const sem = Math.round(total ? (payload.weights.semantic / total) * 100 : 75);
      const soc = Math.round(total ? (payload.weights.social / total) * 100 : 10);
      const tru = 100 - sem - soc;
      if (sem < 0 || soc < 0 || tru < 0) throw new BadRequestException('Trọng số phải không âm và tổng bằng 100%.');
      nextPotential[goalIndex] = [sem, soc, tru];
    } else {
      const vals = [
        Math.round(payload.weights.semantic),
        Math.round(payload.weights.conversion),
        Math.round(payload.weights.priceFit),
        0,
        0,
      ];
      const diff = 100 - vals.reduce((a, b) => a + b, 0);
      vals[0] += diff;
      if (vals.some(v => v < 0 || v > 100)) throw new BadRequestException('Mỗi trọng số phải nằm trong 0–100%.');
      nextPerformance[goalIndex] = vals;
    }

    const nextConfig: MatchingConfig = {
      ...cur.config,
      byStore: {
        ...(cur.config.byStore ?? {}),
        [storeId]: {
          ...existingStore,
          performance: nextPerformance,
          potential: nextPotential,
        },
      },
    };
    return this.save({ revision: cur.revision, config: nextConfig }, editor);
  }

  async save(input: Version, editor: string) {
    const { revision, config } = validateConfig(input);
    const current = await this.current();
    const conflict = () => new ConflictException('Cấu hình đã thay đổi. Hãy mở lại để cập nhật.');
    if (current.revision !== revision) throw conflict();
    await this.db.$transaction(async tx => {
      const inserted = await tx.$executeRaw`INSERT INTO matching_config_versions (revision,config,editor_id)
        VALUES (${revision + 1},${JSON.stringify(config)}::jsonb,${editor}::uuid) ON CONFLICT DO NOTHING`;
      if (!inserted) throw conflict();
      await tx.auditLog.create({ data: { action: 'AI_MATCHING_CONFIG_UPDATED', userId: editor, details: { revision: revision + 1 } } });
    });
    return { revision: revision + 1, config };
  }
}
