import type { AttemptStorage } from "./checkout-service";

type SecureValues = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
};

const manifest = (value: string | null) => {
  const fields = value?.match(/^parts\.([01])\.([1-9]\d?)$/);
  return fields ? { slot: Number(fields[1]), count: Number(fields[2]) } : null;
};

export const cartPurchaseKey = (userId: string) =>
  `scanms.purchase.${userId}.cart`;

export function purchaseStorage(
  store: SecureValues,
  key: string,
  split: boolean,
): AttemptStorage {
  const partKey = (slot: number, index: number) => `${key}.${slot}.${index}`;
  const clearParts = async (
    parts: NonNullable<ReturnType<typeof manifest>>,
  ) => {
    await Promise.allSettled(
      Array.from({ length: parts.count }, (_, index) =>
        store.deleteItemAsync(partKey(parts.slot, index)),
      ),
    );
  };
  return {
    async get() {
      const raw = await store.getItemAsync(key);
      const parts = manifest(raw);
      if (!parts) return raw;
      const values = await Promise.all(
        Array.from({ length: parts.count }, (_, index) =>
          store.getItemAsync(partKey(parts.slot, index)),
        ),
      );
      if (values.some((value) => value == null))
        throw new Error("Chưa đọc được lần đặt hàng trước.");
      return values.join("");
    },
    async set(value) {
      if (!split) return store.setItemAsync(key, value);
      const old = manifest(await store.getItemAsync(key));
      const chunks = value.match(/[\s\S]{1,400}/gu) ?? [];
      const next = { slot: old?.slot === 0 ? 1 : 0, count: chunks.length };
      try {
        // Commit the manifest only after all encrypted parts are saved.
        for (let index = 0; index < chunks.length; index++)
          await store.setItemAsync(partKey(next.slot, index), chunks[index]);
        await store.setItemAsync(key, `parts.${next.slot}.${next.count}`);
      } catch (error) {
        await clearParts(next);
        throw error;
      }
      if (old) await clearParts(old);
    },
    async remove() {
      const old = manifest(await store.getItemAsync(key));
      await store.deleteItemAsync(key);
      if (old) await clearParts(old);
    },
  };
}
