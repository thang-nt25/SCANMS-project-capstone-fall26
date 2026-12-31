import { BadRequestException } from '@nestjs/common';

export function kolPeriod(days?: number, now = new Date()) {
  if (days === undefined) return undefined;
  if (![7, 30, 90].includes(days)) throw new BadRequestException('Khoảng thời gian không hợp lệ.');
  const day = 86400000;
  const offset = 7 * 3600000;
  const midnight = Math.floor((now.getTime() + offset) / day) * day - offset;
  return { gte: new Date(midnight - (days - 1) * day), lte: now };
}
