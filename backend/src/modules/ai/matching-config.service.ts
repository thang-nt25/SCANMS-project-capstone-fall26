import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { CAMPAIGN_PRESETS, POTENTIAL_PRESETS, reachBands, WEIGHT_KEYS, type CampaignGoal, type MatchingWeights } from './matching-ranking.policy';

export type MatchingConfig = { performance: number[][]; potential: number[][]; bands: number[][] };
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
};

export function configWeights(config: MatchingConfig, goal: CampaignGoal = 'BALANCED', cold = false) {
  const i = goals.indexOf(goal);
  const [category, social, trust] = config.potential[i];
  const values = cold ? [category, 0, 0, social, trust] : config.performance[i];
  return Object.fromEntries(WEIGHT_KEYS.map((key,j) => [key, values[j]/100])) as MatchingWeights;
}

export function configBands(config: MatchingConfig): [number,number][] {
  return config.bands.map(([end,max],i) => {
    const [start,min] = config.bands[i-1] ?? [0,0];
    return [end,(end-start)/(max-min)];
  });
}

export function validateConfig(input: Version): Version {
  const config = input?.config;
  if (!config || !Number.isSafeInteger(input.revision) || input.revision < 0)
    throw new BadRequestException('Thiếu phiên bản cấu hình.');
  for (const [rows,size] of [[config.performance,5],[config.potential,3]] as const) {
    if (!Array.isArray(rows) || rows.length !== goals.length || rows.some(row =>
      !Array.isArray(row) || row.length !== size || row.some(x=>!Number.isInteger(x) || x < 0 || x > 100)
      || row.reduce((sum,n)=>sum+n,0) !== 100))
      throw new BadRequestException('Mỗi mục tiêu cần đủ trọng số nguyên và tổng bằng 100%.');
  }
  const bands = config.bands;
  if (!Array.isArray(bands) || ![defaults.bands.length, 9].includes(bands.length) || bands.some((row,i) =>
    !Array.isArray(row) || row.length !== 2 || !row.every(Number.isSafeInteger)
    || row[0] <= (bands[i-1]?.[0] ?? 0) || row[0] > 999999999999
    || row[1] <= (bands[i-1]?.[1] ?? 0)) || bands[bands.length-1][1] !== 100)
    throw new BadRequestException('Mốc theo dõi và điểm phải tăng dần, kết thúc ở 100 điểm.');
  return {revision:input.revision,config:{performance:config.performance,potential:config.potential,bands}};
}

@Injectable()
export class MatchingConfigService {
  constructor(private readonly db: PrismaService) {}

  async current(): Promise<Version> {
    const [row] = await this.db.$queryRaw<Version[]>`SELECT revision, config FROM matching_config_versions ORDER BY revision DESC LIMIT 1`;
    return row ?? {revision:0,config:defaults};
  }

  history() {
    return this.db.$queryRaw`SELECT v.revision,v.config,v.created_at AS "createdAt",u.full_name AS editor,
      prev.config AS previous FROM matching_config_versions v
      LEFT JOIN users u ON u.id=v.editor_id LEFT JOIN matching_config_versions prev ON prev.revision=v.revision-1
      ORDER BY v.revision DESC LIMIT 50`;
  }

  async save(input: Version, editor: string) {
    const {revision,config} = validateConfig(input);
    const current = await this.current();
    const conflict = () => new ConflictException('Cấu hình đã thay đổi. Hãy mở lại để cập nhật.');
    if (current.revision !== revision) throw conflict();
    await this.db.$transaction(async tx => {
      const inserted = await tx.$executeRaw`INSERT INTO matching_config_versions (revision,config,editor_id)
        VALUES (${revision+1},${JSON.stringify(config)}::jsonb,${editor}::uuid) ON CONFLICT DO NOTHING`;
      if (!inserted) throw conflict();
      await tx.auditLog.create({data:{action:'AI_MATCHING_CONFIG_UPDATED',userId:editor,details:{revision:revision+1}}});
    });
    return {revision:revision+1,config};
  }
}
