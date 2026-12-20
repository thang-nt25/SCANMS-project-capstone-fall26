const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';

/** Match shipping's pickup-address priority, including warehouses created by Admin. */
export function storeDispatchWarehouse(source: unknown) {
  const store = object(source);
  const onboarding = object(store.onboardingData);
  const warehouse = object(store.returnWarehouse);
  const registeredAddress = text(onboarding.warehouseAddress) || text(store.warehouseAddress);
  const location = registeredAddress ? object(onboarding.warehouseLocation) : warehouse;
  const structured = [text(location.detailAddress), text(location.wardName), text(location.districtName), text(location.provinceName)].filter(Boolean).join(', ');
  const address = registeredAddress || text(warehouse.address) || structured;
  const localSummary = [text(location.districtName), text(location.provinceName)].filter(Boolean).join(' · ');
  const pieces = address.split(',').map(part => part.trim()).filter(Boolean);
  return { address, summary: localSummary || (pieces.length >= 2 ? pieces.slice(-2).join(' · ') : address) };
}
