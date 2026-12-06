import { BadRequestException } from '@nestjs/common';

const platformHosts = new Map<string, string[]>([
  ['TIKTOK', ['tiktok.com']],
  ['YOUTUBE', ['youtube.com', 'youtu.be']],
  ['FACEBOOK', ['facebook.com', 'fb.watch']],
  ['INSTAGRAM', ['instagram.com']],
]);

export function validateSampleVideoPlatform(
  url: URL,
  sample: {
    socialPlatformSnapshot?: string | null;
    socialChannel?: { platformName: string } | null;
  },
): void {
  const platform = sample.socialPlatformSnapshot || sample.socialChannel?.platformName;
  const domains = platformHosts.get(platform?.trim().toUpperCase() ?? '');
  if (domains && !domains.some(domain => url.hostname === domain || url.hostname.endsWith(`.${domain}`))) {
    throw new BadRequestException(`Link video phải thuộc nền tảng ${platform} đã cam kết.`);
  }
}
