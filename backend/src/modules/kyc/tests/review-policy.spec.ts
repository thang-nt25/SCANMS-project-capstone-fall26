import { KycService } from '../kyc.service';
import { originalRules, forSubmission, enforcePolicy } from '../review-policy';
const rules = { ...originalRules, version: 'v1', age: 18, followers: 500, proof: true, retryDays: 7 };
const channel = {
  platform: 'TIKTOK',
  channelUrl: 'https://example.test/user',
  channelProofUrl: 'https://example.test/proof',
  followerCount: 500,
};
const input = { birthDate: '1990-01-01' };
it('requires a contact phone by default only for new applications', async () => {
  const service = new KycService({ auditLog: { findMany: async () => [] } } as any);
  const { active } = await service.policyHistory();
  expect(() => enforcePolicy(active, {}, [channel], '   ')).toThrow('số điện thoại');
  expect(() => enforcePolicy(active, {}, [channel], '0900000000')).not.toThrow();
  const legacy = forSubmission(active, { needsInfo: true }, 'UNVERIFIED');
  expect(() => enforcePolicy(legacy, {}, [channel])).not.toThrow();
});
it('accepts a qualifying application', () =>
  expect(() => enforcePolicy(rules, input, [channel])).not.toThrow());
it.each([
  [{ age: 100 }],
  [{ followers: 501 }],
  [{ channels: 2 }],
  [{ bank: true }],
  [{ phone: true }],
  [{ platforms: [] }],
])('enforces configured limits %j', (patch) =>
  expect(() => enforcePolicy({ ...rules, ...patch }, input, [channel])).toThrow(),
);
it('rejects a missing proof, duplicate channel, or invalid birth date', () => {
  expect(() => enforcePolicy(rules, input, [{ ...channel, channelProofUrl: '' }])).toThrow();
  expect(() => enforcePolicy(rules, input, [channel, channel])).toThrow();
  expect(() => enforcePolicy(rules, { birthDate: '1990-02-31' }, [channel])).toThrow();
});
it('retains submitted criteria for supplements and observes retry deadlines', () => {
  const meta = { needsInfo: true, reviewPolicy: rules, reviewedAt: '2026-01-01' };
  expect(forSubmission(originalRules, meta, 'UNVERIFIED')).toBe(rules);
  expect(() => forSubmission(originalRules, meta, 'REJECTED', Date.parse('2026-01-07'))).toThrow();
  expect(forSubmission(originalRules, meta, 'REJECTED', Date.parse('2026-01-08'))).toBe(originalRules);
});
it('selects effective version and skips superseded schedules', async () => {
  const rows = [
    ['v3', 50, 100],
    ['v2', 20, 60],
    ['v1', 10, 10],
  ].map(([id, created, starts]) => ({
    id,
    createdAt: new Date(+created),
    details: { rules, starts: new Date(+starts).toISOString() },
  }));
  const service = new KycService({ auditLog: { findMany: async () => rows } } as any);
  const clock = jest.spyOn(Date, 'now');
  try {
    clock.mockReturnValue(70);
    expect((await service.policyHistory()).active.version).toBe('v1');
    clock.mockReturnValue(100);
    expect((await service.policyHistory()).active.version).toBe('v3');
  } finally {
    clock.mockRestore();
  }
});
