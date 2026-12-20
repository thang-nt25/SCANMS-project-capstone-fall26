import { BadRequestException } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import {
  IsBoolean,
  IsInt,
  IsString,
  Min,
  Max,
  IsEnum,
  IsArray,
  ArrayNotEmpty,
  ArrayUnique,
  MaxLength,
  IsOptional,
  IsISO8601,
} from 'class-validator';

export const policyAction = 'KOL_REVIEW_POLICY';
export class PolicyInput {
  @IsInt() @Min(18) @Max(100) age: number;
  @IsInt() @Min(0) @Max(2147483647) followers: number;
  @IsInt() @Min(1) @Max(5) channels: number;
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsEnum(SocialPlatform, { each: true })
  platforms: SocialPlatform[];
  @IsBoolean() bank: boolean;
  @IsBoolean() proof: boolean;
  @IsBoolean() phone: boolean;
  @IsInt() @Min(1) @Max(8760) hours: number;
  @IsInt() @Min(1) @Max(365) supplementDays: number;
  @IsInt() @Min(0) @Max(365) retryDays: number;
  @IsBoolean() reminders: boolean;
  @IsBoolean() retry: boolean;
  @IsBoolean() supplement: boolean;
  @IsString() @MaxLength(500) reason: string;
  @IsOptional() @IsISO8601({ strict: true }) starts?: string;
}

export const originalRules = {
  age: 0,
  followers: 0,
  channels: 1,
  platforms: Object.values(SocialPlatform),
  bank: false,
  proof: false,
  phone: false,
  hours: 0,
  supplementDays: 0,
  retryDays: 0,
  reminders: false,
  retry: true,
  supplement: true,
  version: 'original',
};
export type Rules = typeof originalRules;
export function forSubmission(current: Rules, meta: any, status?: string, now = Date.now()): Rules {
  const previous: Rules = meta?.reviewPolicy ?? originalRules;
  if (status === 'REJECTED') {
    if (!previous.retry) throw new BadRequestException('Hồ sơ đã bị từ chối và không được gửi lại.');
    const until = Date.parse(meta?.reviewedAt) + previous.retryDays * 86400000;
    if (now < until)
      throw new BadRequestException(
        'Được đăng ký lại từ ' + new Date(until).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
      );
  }
  if (status === 'UNVERIFIED' && (meta?.needsInfo || meta?.reviewStatus === 'NEEDS_INFO')) {
    return previous;
  }
  return current;
}

type Channel = {
  platform?: string;
  channelUrl?: string;
  channelProofUrl?: string;
  followerCount?: number | string;
};
export function enforcePolicy(
  r: Rules,
  input: { birthDate?: string; bankName?: string; bankAccountName?: string; bankAccountNumber?: string },
  channels: Channel[],
  phone?: string | null,
) {
  const fail = (message: string) => {
    throw new BadRequestException(message);
  };
  if (r.phone && !phone?.trim()) fail('Vui lòng bổ sung số điện thoại trong tài khoản.');
  if (r.version === 'original') return;
  const dob = input.birthDate ?? '';
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(dob) ||
    !Number.isFinite(Date.parse(dob)) ||
    new Date(dob).toISOString().slice(0, 10) !== dob ||
    +dob.slice(0, 4) < 1900 ||
    +today.slice(0, 4) - +dob.slice(0, 4) - Number(today.slice(5) < dob.slice(5)) < r.age
  )
    fail('Kiểm tra ngày sinh. Độ tuổi tối thiểu là ' + r.age + ' tuổi.');
  if (r.bank && ![input.bankName, input.bankAccountName, input.bankAccountNumber].every((x) => x?.trim()))
    fail('Vui lòng nhập đủ thông tin ngân hàng.');
  if (new Set(channels.map((c) => c.platform)).size !== channels.length)
    fail('Mỗi nền tảng chỉ được khai báo một lần.');
  const urls = new Set<string>();
  let total = 0;
  for (const c of channels) {
    if (!r.platforms.some((p) => p === c.platform)) fail('Nền tảng chưa được chấp nhận.');
    const url = c.channelUrl
      ?.trim()
      .replace(/[?#].*$/, '')
      .replace(/\/+$/, '')
      .toLowerCase();
    if (!url || !/^https?:\/\/[^/\s]+/.test(url) || urls.has(url))
      throw new BadRequestException('Liên kết kênh không hợp lệ hoặc trùng nhau.');
    urls.add(url);
    if (r.proof && c === channels[0] && !c.channelProofUrl?.trim()) fail('Cần minh chứng kênh chính.');
    const count = Number(c.followerCount ?? 0);
    if (!Number.isInteger(count) || count < 0) fail('Lượt theo dõi không hợp lệ.');
    total += count;
  }
  if (urls.size < r.channels || total < r.followers || total > 2147483647)
    fail('Yêu cầu tối thiểu ' + r.channels + ' kênh và tổng ' + r.followers + ' lượt theo dõi hợp lệ.');
}
