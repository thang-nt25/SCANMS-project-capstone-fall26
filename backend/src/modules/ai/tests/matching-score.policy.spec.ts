import { AXES, resolveMatchingWeights, gaussianPriceFit, bayesianConversion, timeDecay, rankMatchingCohort, MatchingAxes } from '../matching-score.policy';
const vector = (score:number):MatchingAxes => Object.fromEntries(AXES.map(axis=>[axis,score])) as MatchingAxes;
import { socialReach } from '../matching-score.policy';
describe('continuous matching policy',()=>{
  it.each([[100,1],[1000,10],[3200,21],[5000,30],[10000,40],[50000,60],[83000,71],[110000,80],[150000,90],[200000,100]])('maps %i followers to the first count reaching %i points', (followers, points) => {
    expect(socialReach(followers - 1,null)).toBeLessThan(points);
    expect(socialReach(followers,null)).toBe(points);
    expect(socialReach(followers,0)).toBeCloseTo(.7 * socialReach(followers,null));
  });
  it.each([[0,0],[3250,21.25],[25000,47.5],[83060,71.02],[112000,80.5],[152500,90.5],[280000,100],[650000,100]])('preserves fractional reach and caps %i followers', (followers,points) => {
    expect(socialReach(followers,null)).toBeCloseTo(points,8);
  });
  it.each([1,21,71])('explains a rounded score of %i', score => {
    const w = resolveMatchingWeights('BALANCED',{semantic:1,conversion:0,priceFit:0,social:0,trust:0});
    const [row] = rankMatchingCohort([{...vector(score),trustAndReliabilityScore:100}],w);
    const {rawScore,weighted} = row.calculation;
    expect(rawScore).toBeCloseTo(score);
    expect(weighted).toBeCloseTo(score);
    expect(row.contributions.categoryScore).toBeCloseTo(score);
    expect(row.score).toBe(score);
  });
  it('validates finite complete normalized weights',()=>{
    expect(()=>resolveMatchingWeights('BALANCED',{semantic:1,conversion:1,priceFit:0,social:0,trust:0})).toThrow();
    expect(()=>resolveMatchingWeights('BALANCED',{semantic:NaN,conversion:0,priceFit:0,social:0,trust:0})).toThrow();
    expect(Object.values(resolveMatchingWeights()).reduce((a,b)=>a+b,0)).toBeCloseTo(1);
  });
  it('has no artificial price floor and is symmetric in log-space',()=>{
    expect(gaussianPriceFit(100,100)).toBe(100);
    expect(gaussianPriceFit(100,500)).toBeLessThan(20);
    expect(gaussianPriceFit(100,500)).toBeCloseTo(gaussianPriceFit(500,100));
  });
  it('does not rank one lucky order above established conversions',()=>{
    expect(bayesianConversion(1,2,.03).score).toBeLessThan(bayesianConversion(100,1500,.03).score);
    expect(bayesianConversion(0,0,.03).score).toBe(0);
    expect(bayesianConversion(0,10,.03)).toMatchObject({ adjusted: 0, conservativeRate: 0, marginOfError: null, score: 0 });
    expect(bayesianConversion(20,2,.03).adjusted).toBeLessThanOrEqual(1);
  });
  it('decays revenue by half every 45 days',()=>{
    const now=new Date('2026-12-11T00:00:00Z');
    expect(timeDecay(new Date(now.getTime()-45*86400000),now)).toBeCloseTo(.5);
  });
  it('handles no cohort, equal rows, singleton, and zero axes without NaN',()=>{
    const w=resolveMatchingWeights();
    expect(rankMatchingCohort([],w)).toEqual([]);
    for(const rows of [[vector(0)],[vector(50)],[vector(50),vector(50)]]) {
      const scores=rankMatchingCohort(rows,w);
      expect(scores.every(row=>Number.isFinite(row.score)&&row.score>=0&&row.score<=100)).toBe(true);
      if(scores.length===2) expect(scores[0].score).toBe(scores[1].score);
    }
  });
  it('rewards dominance across active 3-axis weights accurately',()=>{
    const rows=[vector(90),vector(60),{...vector(90),priceFitScore:20}];
    const ranked=rankMatchingCohort(rows,resolveMatchingWeights());
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
    expect(ranked[2].score).toBeLessThan(ranked[0].score);
    expect(ranked[2].calculation.rawScore).toBeCloseTo(ranked[2].calculation.weighted, 1);
    expect(ranked[0].contributions.categoryScore).toBe(36);
  });
});
