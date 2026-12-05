import { NotFoundException } from '@nestjs/common';
import { KycService } from '../kyc.service';

describe('KYC review detail profile association', () => {
  const setup = (log: unknown, profile: unknown) => {
    const findUnique = jest.fn().mockResolvedValue(profile);
    const service = new KycService({
      auditLog: { findFirst: jest.fn().mockResolvedValue(log) },
      collaboratorProfile: { findUnique },
    } as any);
    return { service, findUnique };
  };

  it('fetches only the linked profile by ID, with explicit safe fields', async () => {
    const { service, findUnique } = setup({ details: { profileId: 'original-profile' } }, { id: 'original-profile' });
    await expect(service.getKolReviewDetail('event-1')).resolves.toEqual({ profile: { id: 'original-profile' }, source: 'CURRENT_PROFILE' });
    const query = findUnique.mock.calls[0][0];
    expect(query.where).toEqual({ id: 'original-profile' });
    expect(query.select.user.select.passwordHash).toBeUndefined();
    expect(query.select.user.select.socialChannels.select.channelUrl).toBe(true);
    expect(query.select.socialLinksJson).toBe(true);
  });

  it('never guesses a profile from an old event with only an applicant name', async () => {
    const { service, findUnique } = setup({ details: { applicantName: 'Same name' } }, {});
    await expect(service.getKolReviewDetail('event-1')).resolves.toEqual({ profile: null, source: 'CURRENT_PROFILE' });
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('keeps missing/deleted linked profiles explicit', async () => {
    const { service } = setup({ details: { profileId: 'deleted-profile' } }, null);
    await expect(service.getKolReviewDetail('event-1')).resolves.toEqual({ profile: null, source: 'CURRENT_PROFILE' });
  });

  it('supports a recorded legacy review without matching by name', async () => {
    const profile = { id: 'legacy-profile', socialLinksJson: { reviewStatus: 'REJECTED', reviewedAt: '2026-11-01T10:00:00Z' } };
    const { service, findUnique } = setup(null, profile);
    await expect(service.getKolReviewDetail('legacy-profile')).resolves.toEqual({ profile, source: 'CURRENT_PROFILE' });
    expect(findUnique.mock.calls[0][0].where).toEqual({ id: 'legacy-profile' });
  });

  it('rejects an unrelated profile with no history or a nonexistent event', async () => {
    for (const profile of [null, { socialLinksJson: {} }]) {
      const { service } = setup(null, profile);
      await expect(service.getKolReviewDetail('unrelated')).rejects.toBeInstanceOf(NotFoundException);
    }
  });
});
