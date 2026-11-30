import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BottomSheet } from "../../components/BottomSheet";
import { ProductPhoto } from "../../components/ProductPhoto";
import { Button, Caption, Empty, ErrorNotice, Field, Loading, PageControls } from "../../components/ui";
import { Pressable, Text, View } from "react-native";
import { products } from "../../services/scanms";
import { colors } from "../../theme/tokens";
import { money, type Product } from "../../types/contracts";

export function AiMatchProductSheet({ userId, storeId, category, close, select }: {
  userId: string;
  storeId: string;
  category?: string | null;
  close(): void;
  select(product: Product | null | undefined): void;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const keyword = search.trim().normalize("NFC");
  const result = useQuery({
    queryKey: [userId, "ai-match-products", storeId, page, keyword],
    queryFn: ({ signal }) => products("SHOP_MANAGER", page, keyword, storeId, signal, { scope: "chat-share" }),
  });
  return <BottomSheet title="Phạm vi đối sánh" close={close}>
    {category && <Button title={`Ngành hàng của Shop · ${category}`} soft onPress={() => select(undefined)} />}
    <Button title="Tất cả ngành hàng" secondary onPress={() => select(null)} />
    <Field label="Tìm sản phẩm đã duyệt" placeholder="Tên hoặc mã sản phẩm (SKU)…" value={search}
      autoCapitalize="none" returnKeyType="search" onChangeText={value => { setSearch(value); setPage(1); }} />
    <ErrorNotice error={result.error} retry={() => void result.refetch()} />
    {result.isLoading && <Loading />}
    {result.isSuccess && !result.data.items.length && <Empty text="Không tìm thấy sản phẩm đã duyệt." />}
    {result.data?.items.map(product => (
      <Pressable key={product.id} accessibilityRole="button" onPress={() => select(product)}
        style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 10 }}>
        <ProductPhoto uri={product.imageUrl} style={{ width: 40, height: 40, borderRadius: 6 }} resizeMode="contain" />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.ink, fontWeight: "600" }}>{product.title}</Text>
          <Caption>{money(product.price)}</Caption>
        </View>
      </Pressable>
    ))}
    <PageControls page={page} totalPages={result.data?.totalPages || 1} loading={result.isFetching} onChange={setPage} />
  </BottomSheet>;
}
