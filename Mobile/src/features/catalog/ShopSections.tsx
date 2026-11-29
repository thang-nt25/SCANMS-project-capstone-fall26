import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, Alert, AppState, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Avatar, Icon } from "../../components/commerce";
import { Button } from "../../components/ui";
import { ProductPhoto } from "../../components/ProductPhoto";
import { colors } from "../../theme/tokens";
import type { Product, Store } from "../../types/contracts";
import { useAuth } from "../auth/AuthProvider";

export function ShopBrand() {
  return <View style={s.brand}><Image source={{ uri: "https://scanms.io.vn/scanms-logo-badge.png" }} style={s.logo} />
    <Text style={s.wordmark}>Scan<Text style={{ color: colors.strong, fontStyle: "italic" }}>MS</Text><Text style={{ color: colors.brand }}>✦</Text></Text></View>;
}

function categoryThumbnail(name: string, products: readonly Product[]) {
  const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();
  if (normalized.includes("cham soc da") || normalized.includes("my pham")) return "https://scanms.io.vn/assets/categories/skin-v1.png";
  if (normalized.includes("suc khoe") || normalized.includes("thuc pham")) return "https://scanms.io.vn/assets/categories/health-v1.png";
  if (normalized.includes("thoi trang")) return "/assets/products/real/linen-dress.jpg";
  if (normalized.includes("dien tu")) return "/assets/products/real/wireless-earbuds.jpg";
  return products.find(item => item.categoryName === name)?.imageUrl;
}

function homeCategories(categories: readonly { name: string; count?: number }[]) {
  const groups = new Map<string, { name: string; names: string[]; count?: number }>();
  for (const category of categories) {
    const name = category.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();
    const label = name.includes("my pham") || name.includes("cham soc da") ? "Chăm sóc da"
      : name.includes("dien tu") || name.includes("gia dung") ? "Điện tử & Gia dụng"
      : name.includes("thoi trang") ? "Thời trang & Phụ kiện"
      : name.includes("suc khoe") || name.includes("thuc pham") ? "Sức khỏe & Dinh dưỡng" : category.name;
    const current = groups.get(label);
    groups.set(label, { name: label, names: [...(current?.names ?? []), category.name],
      count: category.count === undefined ? current?.count : (current?.count ?? 0) + category.count });
  }
  return [...groups.values()].sort((a, b) => (b.count ?? 0) - (a.count ?? 0));
}

export function ShopDiscovery({ categories, stores, products, selectCategory, selectStore, browseProducts }: {
  categories: readonly { name: string; count?: number }[];
  stores: readonly Store[];
  products: readonly Product[];
  selectCategory(value: string): void;
  selectStore(value: string): void;
  browseProducts(): void;
}) {
  const rail = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const pauseUntil = useRef(0);
  const [reducedMotion, setReducedMotion] = useState(true);
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const cycle = stores.length * 280;
  const looping = stores.length > 1;
  const storeKey = stores.map(store => store.id).join("|");
  const pause = () => { pauseUntil.current = Date.now() + 1600; };
  const step = (direction: number) => {
    pause();
    const next = offset.current + direction * 280;
    offset.current = looping ? cycle + ((next - cycle) % cycle + cycle) % cycle : Math.max(0, next);
    rail.current?.scrollTo({ x: offset.current, animated: false });
  };
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReducedMotion(value); });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReducedMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    offset.current = looping ? cycle : 0;
    rail.current?.scrollTo({ x: offset.current, animated: false });
  }, [storeKey, cycle, looping]);
  useEffect(() => {
    if (!looping || !focused || reducedMotion) return;
    const timer = setInterval(() => {
      if (AppState.currentState !== "active" || Date.now() < pauseUntil.current) return;
      const next = offset.current + 1;
      offset.current = next >= cycle * 2 ? next - cycle : next;
      rail.current?.scrollTo({ x: offset.current, animated: false });
    }, 32);
    return () => clearInterval(timer);
  }, [cycle, looping, focused, reducedMotion]);
  return <View style={s.discovery}>
    <View style={s.categoryPanel}>
    <View style={s.categoryHeading}>
      <Text style={s.categoryTitle}>Ngành hàng</Text>
      <Pressable accessibilityRole="button" onPress={browseProducts} style={s.allProducts}>
        <Text style={s.allProductsLabel}>Tất cả sản phẩm</Text><Icon name="arrow-right" size={16} />
      </Pressable>
    </View>
    <View style={s.categories}>{homeCategories(categories).map(category => <Pressable key={category.name} accessibilityRole="button"
      accessibilityLabel={`Ngành hàng ${category.name}`} onPress={() => selectCategory(category.names.join("|"))} style={s.category}>
      <ProductPhoto uri={categoryThumbnail(category.names[0], products)} style={s.categoryImage} resizeMode="contain" />
      <View style={{ flex: 1 }}><Text style={s.categoryName}>{category.name}</Text>
        {category.count !== undefined && <Text style={s.caption}>{category.count} sản phẩm</Text>}</View>
    </Pressable>)}</View>
    </View>
    <View style={s.heading}><View style={{ flex: 1 }}><Text style={s.eyebrow}>THƯƠNG HIỆU TRÊN SCANMS</Text>
      <Text style={s.title}>Gian hàng đối tác tiêu biểu</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Gian hàng trước" style={s.arrow} onPress={() => step(-1)}><Icon name="arrow-left" size={18} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Gian hàng tiếp theo" style={s.arrow} onPress={() => step(1)}><Icon name="arrow-right" size={18} /></Pressable>
    </View>
    <ScrollView ref={rail} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 10 }}
      onContentSizeChange={() => { offset.current = looping ? cycle : 0; rail.current?.scrollTo({ x: offset.current, animated: false }); }}
      onTouchStart={() => { pauseUntil.current = Infinity; }} onTouchEnd={pause} onTouchCancel={pause}
      onScrollBeginDrag={() => { pauseUntil.current = Infinity; }} onScrollEndDrag={pause} onMomentumScrollEnd={pause}
      onScroll={({ nativeEvent }) => { offset.current = nativeEvent.contentOffset.x; }} scrollEventThrottle={32}>
      {(looping ? [0, 1, 2] : [1]).flatMap(copy => stores.map(store => <View key={`${copy}-${store.id}`} style={s.store}
        accessibilityElementsHidden={copy !== 1} importantForAccessibility={copy === 1 ? "auto" : "no-hide-descendants"}>
        <View style={s.brand}><Avatar uri={store.logoUrl} name={store.name} size={46} /><View style={{ flex: 1 }}>
          <Text style={s.title}>{store.name}</Text><Text style={s.caption}>{store.categoryName || "Đối tác SCANMS"}</Text></View></View>
        {store.totalProducts !== undefined && <Text style={s.caption}>{store.totalProducts} sản phẩm</Text>}
        <Text style={s.caption}>{store.rating != null ? `★ ${Number(store.rating).toFixed(1)}` : "Chưa có đánh giá"}</Text>
        <Text numberOfLines={2} style={s.caption}>{store.description || "Khám phá sản phẩm và thông tin trực tiếp từ gian hàng."}</Text>
        <Button title="Ghé thăm gian hàng" soft onPress={() => selectStore(store.id)} />
      </View>))}
    </ScrollView>
  </View>;
}

export function ShopFooter() {
  const router = useRouter();
  const { session } = useAuth();
  const [kind, setKind] = useState<"sn" | "phone">("sn");
  const [value, setValue] = useState("");
  const tracking = () => router.push({ pathname: "/tracking", params: { [kind]: value.trim() } });
  const workspace = () => router.push(session ? "/(private)/(tabs)" : "/login");
  return <View style={s.footer}>
    <View style={s.tracking}>
      <View style={s.brand}><Icon name="truck" color={colors.strong} /><View style={{ flex: 1 }}>
        <Text style={s.title}>Đơn hàng của bạn đến đâu?</Text><Text style={s.caption}>Tra cứu và đánh giá</Text></View></View>
      <View style={s.brand}>
        <Pressable accessibilityRole="button" accessibilityLabel="Đổi loại tra cứu" style={s.kind}
          onPress={() => { setKind(kind === "sn" ? "phone" : "sn"); setValue(""); }}>
          <Text style={s.categoryName}>{kind === "sn" ? "Mã đơn hàng" : "Số điện thoại"}</Text><Icon name="chevron-down" size={14} /></Pressable>
        <TextInput accessibilityLabel={kind === "sn" ? "Mã đơn hàng" : "Số điện thoại"} value={value} onChangeText={setValue}
          keyboardType={kind === "phone" ? "phone-pad" : "default"} placeholder={kind === "sn" ? "Nhập mã đơn hàng" : "Nhập số điện thoại"}
          placeholderTextColor={colors.muted} style={s.input} onSubmitEditing={tracking} maxLength={60} />
      </View>
      <Button title="Tra cứu" soft disabled={!value.trim()} onPress={tracking} />
    </View>
    <ShopBrand />
    <Text style={s.caption}>Hệ thống quản lý đội ngũ cộng tác viên bán hàng và tiếp thị liên kết</Text>
    <Text style={s.caption}>Kết nối đội ngũ Cộng tác viên / KOL với các nhãn hàng chính hãng.</Text>
    <View style={s.footerColumns}>
      <View style={s.footerColumn}><Text style={s.title}>Dành cho người mua</Text>
        <FooterLink label="Chính sách bảo hộ 14 ngày" onPress={() => Alert.alert("Chính sách bảo hộ 14 ngày", "Bạn có thể gửi yêu cầu đổi trả trong 14 ngày kể từ khi giao hàng thành công. Đăng nhập, mở Đơn mua và chọn đơn hàng để gửi yêu cầu cùng hình ảnh, thông tin sản phẩm.")} />
        <FooterLink label="Tra cứu tình trạng vận đơn" onPress={() => router.push("/tracking")} />
        <Text style={s.caption}>Quy chuẩn hàng chính hãng</Text><Text style={s.caption}>Giải quyết khiếu nại</Text></View>
      <View style={s.footerColumn}><Text style={s.title}>Dành cho đối tác</Text>
        <FooterLink label="Cộng tác viên và KOL" onPress={workspace} /><FooterLink label="Gian hàng và doanh nghiệp" onPress={workspace} />
        <FooterLink label="Đăng nhập tài khoản" onPress={workspace} />
        {!session && <FooterLink label="Đăng ký trở thành đối tác" onPress={() => router.push("/register")} />}</View>
    </View>
    <Text style={s.title}>An toàn và bảo mật</Text>
    <Text style={s.caption}>SCANMS bảo vệ dữ liệu tài khoản, thông tin đơn hàng và quy trình đối soát đối tác.</Text>
    <Text style={s.copyright}>© 2026 SCANMS · FA26SE032</Text>
  </View>;
}

function FooterLink({ label, onPress }: { label: string; onPress(): void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={s.footerLink}><Text style={s.caption}>{label}</Text></Pressable>;
}

const s = StyleSheet.create({
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  logo: { width: 30, height: 30, borderRadius: 10 },
  wordmark: { fontSize: 20, fontWeight: "800", letterSpacing: -1, color: colors.ink },
  title: { color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: "700" },
  caption: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  discovery: { gap: 12, paddingVertical: 14 },
  categoryPanel: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 12, gap: 10 },
  categoryHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  categoryTitle: { fontSize: 16, lineHeight: 22, fontWeight: "700", color: colors.ink },
  allProducts: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36 },
  allProductsLabel: { fontSize: 11, fontWeight: "600", color: colors.ink },
  categories: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8 },
  category: { width: "48.5%", flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.white, padding: 8, minHeight: 76 },
  categoryImage: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  categoryName: { color: colors.ink, fontSize: 11, lineHeight: 16, fontWeight: "600" },
  heading: { flexDirection: "row", gap: 6, alignItems: "center", marginTop: 6 },
  eyebrow: { color: colors.strong, fontSize: 9, fontWeight: "700", letterSpacing: 1, marginBottom: 5 },
  arrow: { width: 36, height: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: 22 },
  store: { width: 270, padding: 14, gap: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  footer: { marginTop: 20, padding: 14, gap: 10, borderRadius: 14, backgroundColor: colors.sand },
  tracking: { padding: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 14, gap: 12, marginBottom: 12 },
  kind: { minHeight: 44, flexDirection: "row", gap: 4, alignItems: "center", borderWidth: 1, borderColor: colors.line, borderRadius: 9, paddingHorizontal: 8 },
  input: { minWidth: 0, flex: 1, minHeight: 44, paddingHorizontal: 8, backgroundColor: colors.canvas, borderRadius: 9, borderWidth: 1, borderColor: colors.line, fontSize: 11, color: colors.ink },
  footerColumns: { flexDirection: "row", gap: 14, marginVertical: 8 },
  footerColumn: { flex: 1, gap: 8 },
  footerLink: { minHeight: 34, justifyContent: "center" },
  copyright: { color: colors.muted, fontSize: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line },
});
