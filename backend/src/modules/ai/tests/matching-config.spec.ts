import { MatchingConfigService, defaults, configBands, configWeights, validateConfig } from '../matching-config.service';
import { reachScore, reachBands } from '../matching-ranking.policy';
import { AiRecommendationController } from '../ai-recommendation.controller';
import { ROLES_KEY } from '../../../common/decorators/roles.decorator';

describe('matching configuration',()=>{
  it('keeps existing defaults and interpolates modified bands',()=>{
    expect(defaults.performance).toEqual([[30,25,20,0,25],[20,40,20,0,20],[40,20,15,0,25],[70,0,0,0,30]]);
    expect(configBands(defaults)).toEqual(reachBands);
    const config=structuredClone(defaults);
    config.bands[0]=[2000,10];
    config.performance[0]=[35,25,20,0,20];
    config.potential[0]=[60,0,40];
    expect(validateConfig({revision:0,config}).config).toMatchObject({
      performance: config.performance,
      potential: config.potential,
      bands: config.bands,
    });
    expect(reachScore(1000,configBands(config))).toBe(5);
    expect(configWeights(config).semantic).toBe(.35);
    expect(configWeights(config,'BALANCED',true).semantic).toBe(.6);
  });
  it('rejects malformed presets and non-increasing or uncapped bands',()=>{
    for (const [section,i,j,n] of [['performance',0,2,12],['potential',0,1,-10],['bands',1,0,900],['bands',6,1,99]] as const) {
      const config=structuredClone(defaults);
      config[section][i][j]=n;
      expect(()=>validateConfig({revision:1,config})).toThrow();
    }
  });
  it('restricts edits and history to system administrators',()=>{
    for(const action of ['saveConfig','history'] as const)
      expect(Reflect.getMetadata(ROLES_KEY,AiRecommendationController.prototype[action])).toEqual(['SYSTEM_ADMIN']);
  });
  it('rejects stale edits before writing',async()=>{
    const db={$queryRaw:jest.fn().mockResolvedValue([{revision:2,config:defaults}]),$transaction:jest.fn()};
    await expect(new MatchingConfigService(db as any).save({revision:1,config:defaults},'admin')).rejects.toThrow('đã thay đổi');
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});
