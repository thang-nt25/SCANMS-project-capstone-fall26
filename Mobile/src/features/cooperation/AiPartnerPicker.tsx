import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pressable, Text, View } from "react-native";
import { BottomSheet } from "../../components/BottomSheet";
import { ProductPhoto } from "../../components/ProductPhoto";
import { Button, Field, Loading, ErrorNotice, Empty, PageControls } from "../../components/ui";
import { products } from "../../services/scanms";
import { useMobileNavigation } from "../../navigation/router";
import { colors } from "../../theme/tokens";
import { useAuth } from "../auth/AuthProvider";

export function AiPartnerPicker({ storeId, close }: { storeId: string; close(): void }) {
  const [search, setSearch] = useState(""), [page, setPage] = useState(1);
  const navigation = useMobileNavigation();
  const { session } = useAuth();
  const result = useQuery({
    queryKey: [session!.user.id, "shop-ai-products", storeId, search.trim(), page],
    queryFn: ({ signal }) => products("SHOP_MANAGER", page, search.trim(), storeId, signal),
  });
  return <BottomSheet title="Tìm KOL/KOC bằng AI" close={close}>
    <Button title="Tìm KOL/KOC theo ngành hàng" secondary onPress={() => { close(); navigation.navigate("AiMatching", {}); }} />
    <Field label="Chọn sản phẩm cần quảng bá" value={search} onChangeText={value => { setSearch(value); setPage(1); }} placeholder="Tìm tên sản phẩm, SKU…" />
    <ErrorNotice error={result.error} retry={() => void result.refetch()} />
    {result.isLoading && <Loading />}
    {result.data?.items.length === 0 && <Empty text="Không có sản phẩm phù hợp." />}
    {result.data?.items.map(product => <Pressable key={product.id} accessibilityRole="button" accessibilityLabel={`Tìm KOL cho ${product.title}`}
      onPress={() => { close(); navigation.navigate("AiMatching", { product }); }}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.white }}>
      <ProductPhoto uri={product.imageUrl} style={{ width: 48, height: 48, borderRadius: 8 }} resizeMode="contain" />
      <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: "600" }}>{product.title}</Text><Text style={{ color: colors.strong, marginTop: 4 }}>Xem KOL phù hợp →</Text></View>
    </Pressable>)}
    <PageControls page={page} totalPages={result.data?.totalPages || 1} loading={result.isFetching} onChange={setPage} />
  </BottomSheet>;
}
