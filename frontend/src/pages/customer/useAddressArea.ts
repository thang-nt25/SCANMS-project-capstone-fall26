import { useQuery } from '@tanstack/react-query';
type Point = [number, number];

// Only search administrative names. Never send the recipient, phone or house number.
async function findArea(area: string, signal: AbortSignal): Promise<Point> {
  await Promise.resolve();
  signal.throwIfAborted();
  const url = new URL('/search', import.meta.env.VITE_NOMINATIM_URL || 'https://nominatim.openstreetmap.org');
  url.search = new URLSearchParams({ q: area, countrycodes: 'vn', format: 'jsonv2', limit: '1' }).toString();
  try {
    const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]) });
    if (response.ok) {
      const [hit] = await response.json();
      if (hit && !['country', 'state', 'province', 'city'].includes(hit.addresstype)
          && validPoint(Number(hit.lat), Number(hit.lon))) return [Number(hit.lat), Number(hit.lon)];
    }
  } catch {
    signal.throwIfAborted();
  }
  const fallback = new URL('https://photon.komoot.io/api/');
  fallback.search = new URLSearchParams({ q: area, limit: '5' }).toString();
  const response = await fetch(fallback, { signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]) });
  if (response.ok) {
    const { features } = await response.json();
    for (const { properties, geometry } of features ?? []) {
      const [lng, lat] = geometry?.coordinates ?? [];
      if (properties?.countrycode === 'VN' && !['country','state','city'].includes(properties.type)
          && validPoint(lat, lng)) return [lat, lng];
    }
  }
  throw new Error('Không tìm thấy khu vực');
}

function validPoint(lat: number, lng: number) {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat > 8 && lat < 24 && lng > 102 && lng < 118;
}

export function useAddressArea(area: string, enabled: boolean) {
  return useQuery({
    queryKey: ['address-preview-area', area],
    enabled: enabled && !!area,
    queryFn: ({ signal }) => findArea(area, signal),
    staleTime: 30 * 60_000,
    retry: false,
  });
}
