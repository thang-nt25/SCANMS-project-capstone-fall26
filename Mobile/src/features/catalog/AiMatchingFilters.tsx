import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { BottomSheet } from "../../components/BottomSheet";
import { Button, Caption, Field } from "../../components/ui";
import type { KocRecommendationFilters } from "../../services/scanms";
import { colors } from "../../theme/tokens";
import { parseMinimumConversion } from "./ai-matching-input";

type Filters = Omit<KocRecommendationFilters, "mode" | "category" | "search">;
export const defaultAiFilters: Filters = { limit: 6 };

function Choices<T extends string | number | undefined>({ label, options, value, select }: {
  label: string;
  options: ReadonlyArray<readonly [T, string]>;
  value: T;
  select(value: T): void;
}) {
  return <View style={{ gap: 6 }}>
    <Caption>{label}</Caption>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {options.map(([id, title]) => (
        <Pressable key={title} accessibilityRole="button" accessibilityState={{ selected: id === value }}
          onPress={() => select(id)}
          style={{ paddingHorizontal: 12, minHeight: 40, justifyContent: "center", borderRadius: 10,
            borderWidth: 1, borderColor: id === value ? colors.brand : colors.line,
            backgroundColor: id === value ? colors.soft : colors.white }}>
          <Text style={{ color: colors.ink, fontWeight: id === value ? "700" : "500" }}>{title}</Text>
        </Pressable>
      ))}
    </View>
  </View>;
}

export function AiMatchingFilters({ filters, coldStart, close, apply }: {
  filters: Filters;
  coldStart: boolean;
  close(): void;
  apply(filters: Filters): void;
}) {
  const [draft, setDraft] = useState(filters);
  const [conversion, setConversion] = useState(filters.minConversionRate?.toString().replace(".", ",") ?? "");
  const rate = parseMinimumConversion(conversion);
  return <BottomSheet title="Bộ lọc KOL/KOC" close={close}>
    <Choices<Filters["minTier"]> label="Cấp bậc" value={draft.minTier}
      options={[[undefined, "Tất cả"], ["BRONZE", "Từ Đồng"], ["SILVER", "Từ Bạc"], ["GOLD", "Từ Vàng"], ["DIAMOND", "Kim Cương"]]}
      select={(minTier) => setDraft({ ...draft, minTier })} />
    {!coldStart && <>
      <Choices<Filters["priceRange"]> label="Khoảng giá phù hợp" value={draft.priceRange}
        options={[[undefined, "Tất cả"], ["UNDER_200K", "Dưới 200.000 đ"], ["FROM_200K_TO_500K", "200.000–500.000 đ"],
          ["FROM_500K_TO_1M", "500.000–1.000.000 đ"], ["OVER_1M", "Trên 1.000.000 đ"]]}
        select={(priceRange) => setDraft({ ...draft, priceRange })} />
      <Field label="Tỷ lệ chuyển đổi tối thiểu (%)" placeholder="Ví dụ: 2,5" keyboardType="decimal-pad" value={conversion}
        onChangeText={setConversion} />
      {rate === null && <Caption>Nhập một số từ 0 đến 15, ví dụ 2,5.</Caption>}
    </>}
    <Choices<number> label="Số gợi ý" value={draft.limit ?? 6}
      options={[[3, "3 hồ sơ"], [6, "6 hồ sơ"], [12, "12 hồ sơ"], [24, "24 hồ sơ"]]}
      select={(limit) => setDraft({ ...draft, limit })} />
    <Button title="Áp dụng bộ lọc" disabled={!coldStart && rate === null} onPress={() =>
      apply({ ...draft, minConversionRate: coldStart ? draft.minConversionRate : rate || undefined })} />
    <Button title="Đặt lại" secondary onPress={() => { setDraft(defaultAiFilters); setConversion(""); }} />
  </BottomSheet>;
}
