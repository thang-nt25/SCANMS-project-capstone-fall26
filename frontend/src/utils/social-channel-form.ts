export const SOCIAL_CHANNEL_FIELDS: Record<string, { nameLabel: string; namePlaceholder: string; urlPlaceholder: string; audienceLabel: string; proofLabel: string; hosts: string[] }> = {
  TIKTOK: { nameLabel: 'Tên tài khoản TikTok', namePlaceholder: '@ten_tai_khoan', urlPlaceholder: 'https://www.tiktok.com/@ten_tai_khoan', audienceLabel: 'Số người theo dõi', proofLabel: 'Ảnh quản trị kênh TikTok', hosts: ['tiktok.com'] },
  YOUTUBE: { nameLabel: 'Tên kênh YouTube', namePlaceholder: '@ten_kenh', urlPlaceholder: 'https://www.youtube.com/@ten_kenh', audienceLabel: 'Số người đăng ký', proofLabel: 'Ảnh YouTube Studio', hosts: ['youtube.com', 'youtu.be'] },
  INSTAGRAM: { nameLabel: 'Tên tài khoản Instagram', namePlaceholder: '@ten_tai_khoan', urlPlaceholder: 'https://www.instagram.com/ten_tai_khoan', audienceLabel: 'Số người theo dõi', proofLabel: 'Ảnh quản trị Instagram', hosts: ['instagram.com'] },
  FACEBOOK: { nameLabel: 'Tên trang hoặc tài khoản Facebook', namePlaceholder: 'Tên trang của bạn', urlPlaceholder: 'https://www.facebook.com/ten_tai_khoan', audienceLabel: 'Số người theo dõi', proofLabel: 'Ảnh quản trị Facebook', hosts: ['facebook.com', 'fb.com'] },
  OTHER: { nameLabel: 'Tên kênh hoặc tài khoản', namePlaceholder: 'Nhập tên kênh của bạn', urlPlaceholder: 'https://example.com/kenh-cua-ban', audienceLabel: 'Số người theo dõi', proofLabel: 'Ảnh quản trị kênh', hosts: [] },
};

export function socialChannelFields(platform: string, customerName?: string | null) {
  const fields = SOCIAL_CHANNEL_FIELDS[platform] || SOCIAL_CHANNEL_FIELDS.OTHER;
  const handle = (customerName || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30);
  if (!handle) return fields;
  const urls: Record<string, string> = {
    TIKTOK: `https://www.tiktok.com/@${handle}`,
    YOUTUBE: `https://www.youtube.com/@${handle}`,
    INSTAGRAM: `https://www.instagram.com/${handle}`,
    FACEBOOK: `https://www.facebook.com/${handle}`,
  };
  return {
    ...fields,
    namePlaceholder: platform === 'FACEBOOK' || platform === 'OTHER' ? customerName!.trim() : `@${handle}`,
    urlPlaceholder: urls[platform] || fields.urlPlaceholder,
  };
}

export function socialChannelUrlError(platform: string, value: string): string | null {
  if (!value.trim()) return 'Vui lòng nhập đường dẫn kênh';
  let url: URL;
  try { url = new URL(value.trim()); } catch { return 'Nhập đường dẫn đầy đủ, bắt đầu bằng https://'; }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return 'Đường dẫn kênh phải dùng http:// hoặc https://';
  const { hosts } = socialChannelFields(platform);
  if (hosts.length && !hosts.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`)))
    return `Đường dẫn phải thuộc ${hosts[0]}`;
  return null;
}
