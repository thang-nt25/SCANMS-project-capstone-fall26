import { useState } from 'react';

type RatePolicy = {baseRate:number; maxRate:number; approvalThreshold:number};

export function useDealRate(policy: RatePolicy | null | undefined) {
  const [manual, setRate] = useState<number | '' | null>(null);
  // Both Deal forms use 0.1% increments and require strictly more than the standard rate.
  const minRate = policy ? (Math.floor(policy.baseRate * 10 + 1e-8) + 1) / 10 : 0;
  const maxRate = policy?.maxRate ?? 0;
  const approvalThreshold = policy?.approvalThreshold ?? 0;
  const available = minRate > 0 && minRate <= maxRate;
  // Prefer whole percentages, but keep a valid suggestion under a fractional cap.
  const rounded = Math.ceil(minRate);
  const suggested = rounded <= maxRate ? rounded : minRate;
  const rate = !available || manual === '' ? '' as const : manual ?? suggested;
  const invalid = rate === '' || !Number.isFinite(rate) || rate < minRate || rate > maxRate;
  const presets = available ? [...new Set([suggested, rounded + 2, Math.floor(approvalThreshold), Math.floor(maxRate)])]
    .filter(n=>n>=minRate && n<=maxRate).sort((a,b)=>a-b) : [];
  return {rate,setRate,minRate,maxRate,approvalThreshold,available,invalid,presets};
}
