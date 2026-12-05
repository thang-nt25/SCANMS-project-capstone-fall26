import { useRef, useState } from "react";
import { FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Button, Empty, ErrorNotice, Loading, PageControls } from "../../components/ui";
import { BottomSheet } from "../../components/BottomSheet";
import { Icon, SectionHeading, type IconName } from "../../components/commerce";
import { FilterTabs } from "../../components/RecordList";
import { colors } from "../../theme/tokens";
import { api } from "../../services/api";
import { products, publicStores } from "../../services/scanms";
import { useAuth } from "../auth/AuthProvider";
import { MarketplaceBanners } from "./MarketplaceBanners";
import { ShopBrand, ShopDiscovery, ShopFooter } from "./ShopSections";
import { NotificationBell } from "../account/NotificationBell";
import { StoreScope } from "../auth/StoreScope";
import { ProductCard } from "./ProductCard";
import type { Product } from "../../types/contracts";
import { canShop, publicProductId } from "./public-shop-intent";

const Categories = z.array(z.object({ name: z.string(), count: z.number().optional() }));
type CatalogFilter = "store" | "all";
const pageSize = 20;

function hasAvailableDiscount(product: Product) {
  const price = Number(product.price);
  const discounted = Number(product.listPrice ?? product.originalPrice) > price;
  const variants = product.variants?.filter(variant => variant.isActive !== false) ?? [];
  if (!variants.length) return (product.stockQuantity ?? 0) > 0 && discounted;
  const available = variants.filter(variant => variant.stockQuantity > 0);
  return available.some(variant => Number(variant.listPrice) > Number(variant.price ?? product.price)) ||
    (discounted && variants.every(variant => variant.listPrice == null) &&
      available.some(variant => Number(variant.price ?? product.price) === price));
}

export function PublicShopScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ storeId?: string; q?: string }>();
  const { session } = useAuth();
  const list = useRef<FlatList<Product>>(null);
  const productOffset = useRef(0);
  const [search, setSearch] = useState(typeof params.q === "string" ? params.q : "");
  const [keyword, setKeyword] = useState(typeof params.q === "string" ? params.q : "");
  const [storeId, setStoreId] = useState(() => publicProductId(params.storeId));
  const [category, setCategory] = useState("");
  const [openFilter, setOpenFilter] = useState<CatalogFilter>();
  const [discountOnly, setDiscountOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [accountOpen, setAccountOpen] = useState(false);
  const partners = useQuery({ queryKey: ["public-shop-stores"], queryFn: ({ signal }) => publicStores(signal) });
  const categories = useQuery({
    queryKey: ["public-shop-categories"],
    queryFn: async ({ signal }) => Categories.parse(await api.request("/public/products/categories", { signal, anonymous: true })),
  });
  const catalog = useQuery({
    queryKey: ["public-shop-products", page, keyword, storeId, category],
    queryFn: ({ signal }) => products("CUSTOMER", page, keyword, storeId, signal, { category, anonymous: true, limit: pageSize }),
    enabled: !discountOnly,
  });
  const discounts = useQuery({
    queryKey: ["public-shop-discounts", keyword, storeId, category],
    enabled: discountOnly,
    queryFn: async ({ signal }) => {
      const items = new Map<string, Product>();
      for (let next = 1; ; next++) {
        const result = await products("CUSTOMER", next, keyword, storeId, signal, { category, anonymous: true, limit: 48 });
        for (const item of result.items.filter(hasAvailableDiscount)) items.set(item.id, item);
        if (next >= result.totalPages || !result.items.length) return [...items.values()];
      }
    },
  });
  const listed = discountOnly ? discounts : catalog;
  const totalPages = discountOnly ? Math.max(1, Math.ceil((discounts.data?.length ?? 0) / pageSize)) : catalog.data?.totalPages ?? 1;
  const currentPage = Math.min(page, totalPages);
  const items = discountOnly ? discounts.data?.slice((currentPage - 1) * pageSize, currentPage * pageSize) : catalog.data?.items;
  const openProduct = (product: Product) =>
    router.push({ pathname: "/shop-product", params: { id: product.id } });
  const submitSearch = () => {
    setKeyword(search.trim());
    setPage(1);
    Keyboard.dismiss();
  };
  const clearSearch = () => { setSearch(""); setKeyword(""); setPage(1); };
  const toggleFilter = (filter: CatalogFilter) => {
    Keyboard.dismiss();
    setOpenFilter(current => current === filter ? undefined : filter);
  };
  const refresh = () => { void partners.refetch(); void categories.refetch(); void listed.refetch(); };
  const hasFilters = !!(keyword || storeId || category || discountOnly);
  return (
    <View style={s.screen}>
      <Stack.Screen options={{
        headerTitle: () => <ShopBrand />,
        headerTitleAlign: "left",
        headerBackButtonDisplayMode: "minimal",
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.soft },
        headerRight: () => session ? (
          <View style={s.headerActions}>
            <StoreScope><NotificationBell /></StoreScope>
            {canShop(session.user.role) && <Pressable accessibilityRole="button" accessibilityLabel="Giỏ hàng" style={s.headerAction}
              onPress={() => router.push("/(private)/shopping-cart")}><Icon name="shopping-cart" size={20} color={colors.strong} /></Pressable>}
            <Pressable accessibilityRole="button" accessibilityLabel="Tài khoản" style={s.headerAction}
              onPress={() => setAccountOpen(true)}>
              <Icon name="user" size={20} color={colors.strong} />
            </Pressable>
          </View>
        ) : (
          <View style={s.headerActions}>
            <Pressable accessibilityRole="button" accessibilityLabel="Thông báo" style={s.headerAction} onPress={() => router.push("/login")}><Icon name="bell" size={19} /></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Giỏ hàng" style={[s.headerAction, s.cartAction]} onPress={() => router.push("/login")}><Icon name="shopping-cart" size={19} /></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Đăng nhập" style={s.headerAction} onPress={() => router.push("/login")}><Icon name="user" size={19} /></Pressable>
          </View>
        ),
      }} />
      {accountOpen && <BottomSheet title={session?.user.fullName || "Tài khoản"} close={() => setAccountOpen(false)}>
        <View style={{ gap: 10 }}>
          {session && canShop(session.user.role) && <Button title="Đơn mua" secondary onPress={() => {
            setAccountOpen(false); router.push("/(private)/shopping-orders");
          }} />}
          <Button title={session?.user.role === "COLLABORATOR" ? "Về không gian KOL" : "Về không gian của tôi"} secondary onPress={() => {
            setAccountOpen(false); router.navigate("/(private)/(tabs)");
          }} />
          <Button title="Tài khoản của tôi" secondary onPress={() => {
            setAccountOpen(false); router.navigate("/(private)/(tabs)/account");
          }} />
        </View>
      </BottomSheet>}
      <View style={s.toolbar}>
        <View style={s.search}>
          <View style={s.searchLead} pointerEvents="none"><Icon name="search" size={16} color={colors.muted} /></View>
          <TextInput
            accessibilityLabel="Tìm sản phẩm theo tên hoặc mã SKU"
            placeholder="Tìm sản phẩm theo tên hoặc mã SKU"
            placeholderTextColor={colors.muted}
            style={s.input}
            value={search}
            onChangeText={setSearch}
            onSubmitEditing={submitSearch}
            returnKeyType="search"
            maxLength={80}
          />
          {Boolean(search || keyword) && <Pressable accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm"
            style={s.searchAction} onPress={clearSearch}><Icon name="x" size={17} color={colors.muted} /></Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel="Bộ lọc"
            accessibilityState={{ expanded: openFilter === "all", selected: Boolean(category || storeId) }}
            style={[s.searchAction, (openFilter === "all" || category || storeId) ? s.activeShortcut : undefined]}
            onPress={() => toggleFilter("all")}><Icon name="sliders" size={17} color={colors.muted} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Tìm sản phẩm"
            style={({ pressed }) => [s.searchAction, s.submit, pressed && s.pressed]} onPress={submitSearch}>
            <Icon name="search" size={19} />
          </Pressable>
        </View>
        <View style={s.shortcuts}>
          <CatalogShortcut icon="shopping-bag" label="Gian hàng" expanded={Boolean(openFilter)} active={Boolean(storeId)} onPress={() => toggleFilter("store")} />
          <View style={s.shortcutDivider} />
          <CatalogShortcut icon="tag" label="Giảm giá" active={discountOnly} onPress={() => {
            Keyboard.dismiss();
            setDiscountOnly(current => !current);
            setPage(1);
          }} />
          <View style={s.shortcutDivider} />
          <CatalogShortcut icon="truck" label="Tra cứu đơn" onPress={() => router.push("/tracking")} />
        </View>
        {openFilter && <FilterTabs label="Gian hàng" value={storeId} onChange={value => { setStoreId(value); setPage(1); }}
          options={[{ value: "", label: "Tất cả cửa hàng" }, ...(partners.data || []).map(store => ({ value: store.id, label: store.name }))]} />}
        {openFilter === "all" && <FilterTabs label="Danh mục" value={category} onChange={value => { setCategory(value); setPage(1); }}
          options={[{ value: "", label: "Mọi danh mục" }, ...(categories.data || []).map(item => ({ value: item.name, label: item.name }))]} />}
      </View>
      <FlatList
        ref={list}
        data={items || []}
        keyExtractor={item => item.id}
        numColumns={2}
        columnWrapperStyle={s.columns}
        contentContainerStyle={s.list}
        keyboardShouldPersistTaps="handled"
        refreshing={listed.isRefetching || partners.isRefetching || categories.isRefetching}
        onRefresh={refresh}
        ListHeaderComponent={<View style={s.header}>
          <ErrorNotice error={partners.error || categories.error} retry={refresh} />
          {!hasFilters && page === 1 && <MarketplaceBanners products={catalog.data?.items || []} openProduct={openProduct}
            openStores={() => { setOpenFilter("store"); list.current?.scrollToOffset({ offset: 0 }); }}
            browseProducts={() => list.current?.scrollToOffset({ offset: productOffset.current })} />}
          {!hasFilters && page === 1 && <ShopDiscovery categories={categories.data || []} stores={partners.data || []} products={catalog.data?.items || []}
            browseProducts={() => list.current?.scrollToOffset({ offset: productOffset.current })}
            selectCategory={value => { setCategory(value); setPage(1); }}
            selectStore={value => { setStoreId(value); setPage(1); }} />}
          <View onLayout={({ nativeEvent }) => { productOffset.current = nativeEvent.layout.y; }}>
            <SectionHeading title={discountOnly ? "Sản phẩm giảm giá" : partners.data?.find(store => store.id === storeId)?.name || "Sản phẩm SCANMS"} />
          </View>
          <ErrorNotice error={listed.error} retry={() => void listed.refetch()} />
        </View>}
        ListEmptyComponent={listed.isLoading ? <Loading /> : !listed.error ? <Empty text={discountOnly ? "Chưa có sản phẩm giảm giá còn hàng phù hợp." : "Không tìm thấy sản phẩm phù hợp."} /> : undefined}
        renderItem={({ item }) => <ProductCard product={item} grid onPress={() => openProduct(item)} />}
        ListFooterComponent={<><PageControls page={discountOnly ? currentPage : page} totalPages={totalPages} loading={listed.isFetching} onChange={setPage} /><ShopFooter /></>}
      />
    </View>
  );
}

function CatalogShortcut({ icon, label, expanded, active, onPress }: {
  icon: IconName;
  label: string;
  expanded?: boolean;
  active?: boolean;
  onPress(): void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded, selected: active }} onPress={onPress}
      style={({ pressed }) => [s.shortcut, (expanded || active) && s.activeShortcut, pressed && s.pressed]}>
      <Icon name={icon} size={15} color={colors.ink} />
      <Text style={s.shortcutLabel}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  header: { gap: 10, paddingBottom: 12 },
  headerAction: { minHeight: 44, minWidth: 36, justifyContent: "center", alignItems: "center", paddingHorizontal: 6 },
  headerActions: { flexDirection: "row" },
  cartAction: { backgroundColor: colors.brandBorder, borderRadius: 22 },
  link: { fontSize: 13, fontWeight: "700", color: colors.ink },
  toolbar: { backgroundColor: colors.soft, paddingHorizontal: 12, paddingTop: 2, paddingBottom: 10, gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.brandBorder },
  search: { flexDirection: "row", alignItems: "center", backgroundColor: colors.white, borderWidth: 1,
    borderColor: colors.brandBorder, borderRadius: 28, padding: 3 },
  searchLead: { paddingLeft: 10, paddingRight: 6 },
  input: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 2, fontSize: 13, color: colors.ink },
  searchAction: { width: 44, height: 44, justifyContent: "center", alignItems: "center", borderRadius: 22 },
  submit: { backgroundColor: colors.brand },
  shortcuts: { flexDirection: "row", gap: 2, padding: 3, borderRadius: 26, borderWidth: 1,
    borderColor: colors.brandBorder, backgroundColor: colors.canvas, alignSelf: "center", width: "100%", maxWidth: 420 },
  shortcut: { flex: 1, minHeight: 44, paddingHorizontal: 3, paddingVertical: 5, flexDirection: "row", gap: 5,
    alignItems: "center", justifyContent: "center", borderRadius: 22 },
  shortcutDivider: { width: StyleSheet.hairlineWidth, height: 14, alignSelf: "center", backgroundColor: colors.brandBorder },
  activeShortcut: { backgroundColor: colors.brandBorder },
  shortcutLabel: { flexShrink: 1, textAlign: "center", fontSize: 12, fontWeight: "600", color: colors.ink },
  pressed: { opacity: 0.72 },
  list: { padding: 12, paddingBottom: 24 },
  columns: { gap: 10, marginBottom: 10 },
});
