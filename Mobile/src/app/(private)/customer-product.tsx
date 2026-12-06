import { useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Empty, ErrorNotice, Loading, Screen } from "../../components/ui";
import { ProductDetailScreen } from "../../features/catalog/ProductDetailScreen";
import { publicProductId, publicPurchaseMode } from "../../features/catalog/public-shop-intent";
import { useMobileNavigation } from "../../navigation/router";
import { productDetail } from "../../services/scanms";

export default function CustomerProductRoute() {
  const params = useLocalSearchParams<{ id?: string; purchase?: string }>();
  const id = publicProductId(params.id);
  const navigation = useMobileNavigation();
  const detail = useQuery({
    queryKey: ["public-product", id],
    queryFn: ({ signal }) => productDetail(id, signal, true),
    enabled: !!id,
  });
  if (!id || !detail.data) return <Screen scroll>
    {!id && <Empty text="Không tìm thấy sản phẩm." />}
    {detail.isLoading && <Loading />}
    <ErrorNotice error={detail.error} retry={() => void detail.refetch()} />
  </Screen>;
  const product = { ...detail.data.product, store: detail.data.store };
  return <ProductDetailScreen key={id} navigation={navigation}
    route={{ params: { product, purchase: publicPurchaseMode(params.purchase), shopping: true } }} />;
}
