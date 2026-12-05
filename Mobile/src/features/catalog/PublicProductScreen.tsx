import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, Caption, Empty, ErrorNotice, Loading, Screen, Title } from "../../components/ui";
import { ProductPhoto } from "../../components/ProductPhoto";
import { colors } from "../../theme/tokens";
import { money } from "../../types/contracts";
import { productDetail } from "../../services/scanms";
import { useAuth } from "../auth/AuthProvider";
import { canShop, publicProductId } from "./public-shop-intent";

export function PublicProductScreen() {
  const { id: rawId } = useLocalSearchParams<{ id?: string }>();
  const id = publicProductId(rawId);
  const { session } = useAuth();
  const router = useRouter();
  const detail = useQuery({
    queryKey: ["public-product", id],
    queryFn: ({ signal }) => productDetail(id, signal, true),
    enabled: !!id,
  });
  const result = detail.data;
  const purchase = (mode: "BUY_NOW" | "CART") => {
    if (!session) router.push({ pathname: "/login", params: { productId: id, purchase: mode } });
    else if (canShop(session.user.role))
      router.push({ pathname: "/(private)/customer-product", params: { id, purchase: mode } });
  };
  if (!id || !result) return <Screen scroll>
    {!id && <Empty text="Không tìm thấy sản phẩm." />}
    {detail.isLoading && <Loading />}
    <ErrorNotice error={detail.error} retry={() => void detail.refetch()} />
  </Screen>;
  const { product, store, reviews } = result;
  const variants = (product.variants || []).filter(variant => variant.isActive !== false);
  const photos = [...new Set([product.imageUrl, ...(product.subImages || [])].filter(Boolean))];
  const soldOut = variants.length ? variants.every(variant => variant.stockQuantity <= 0) : product.stockQuantity === 0;
  const description = product.description?.replace(/<[^>]+>/g, " ").trim();
  return <Screen scroll>
    <Card>
      <ProductPhoto uri={product.imageUrl} style={s.hero} resizeMode="contain" />
      {photos.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {photos.map(uri => <ProductPhoto key={uri} uri={uri} style={s.photo} resizeMode="contain" />)}
      </ScrollView>}
      <Title>{product.title}</Title>
      <Text style={s.price}>{money(product.price)}</Text>
      <Button title={`Xem cửa hàng ${store.name}`} secondary onPress={() => router.push({ pathname: "/shop", params: { storeId: store.id } })} />
      {soldOut ? <Caption>Hết hàng</Caption> : (!session || canShop(session.user.role)) && <View style={s.actions}>
        <View style={{ flex: 1 }}><Button title="Thêm giỏ hàng" secondary onPress={() => purchase("CART")} /></View>
        <View style={{ flex: 1 }}><Button title="Mua ngay" onPress={() => purchase("BUY_NOW")} /></View>
      </View>}
    </Card>
    {variants.length > 0 && <Card>
      <Title>Phân loại</Title>
      {variants.map(variant => <Caption key={variant.id}>{variant.name} · {variant.stockQuantity > 0 ? money(variant.price ?? product.price) : "Hết hàng"}</Caption>)}
    </Card>}
    {!!description && <Card><Title>Mô tả sản phẩm</Title><Text style={s.description}>{description}</Text></Card>}
    {!!reviews?.totalReviews && <Card>
      <Title>Đánh giá sản phẩm</Title>
      <Caption>{reviews.averageRating?.toFixed(1) || "—"}/5 · {reviews.totalReviews} đánh giá</Caption>
      {reviews.items.slice(0, 3).map(review => <View key={review.id} style={s.review}>
        <Caption>{review.customerName} · {review.rating}/5</Caption><Text style={s.description}>{review.comment}</Text>
      </View>)}
    </Card>}
  </Screen>;
}

const s = StyleSheet.create({
  hero: { width: "100%", height: 245, borderRadius: 12 },
  photo: { width: 54, height: 54, borderRadius: 8, backgroundColor: colors.canvas },
  price: { color: colors.strong, fontSize: 22, fontWeight: "700" },
  actions: { flexDirection: "row", gap: 8 },
  description: { fontSize: 13, lineHeight: 21, color: colors.ink },
  review: { borderTopWidth: 1, borderColor: colors.line, paddingTop: 8, gap: 4 },
});
