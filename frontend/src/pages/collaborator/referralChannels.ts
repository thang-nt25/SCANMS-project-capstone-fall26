export const referralChannels = {
  TIKTOK: 'TikTok',
  YOUTUBE: 'YouTube',
  FACEBOOK: 'Facebook',
  INSTAGRAM: 'Instagram',
  THREADS: 'Threads',
  ZALO: 'Zalo',
  TELEGRAM: 'Telegram',
  SHOPEE_VIDEO: 'Shopee Video',
  LEMON8: 'Lemon8',
  OTHER: 'Đa kênh / Khác',
} as const;

export function referralChannelLabel(channel: string | null) {
  return channel && Object.hasOwn(referralChannels, channel)
    ? referralChannels[channel as keyof typeof referralChannels]
    : referralChannels.OTHER;
}
