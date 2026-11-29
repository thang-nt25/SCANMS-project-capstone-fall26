import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, AppState, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Icon } from "../../components/commerce";
import { colors } from "../../theme/tokens";
import type { Product } from "../../types/contracts";

const bannerShade = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAQAAAAABCAYAAAAxWXB3AAAAJUlEQVR4nGP89ePrf4bhD/4xMDD8hdK42OTIj5pJ/fAcBQz0AwA+AG3py/BByQAAAABJRU5ErkJggg==";
const assetRoot = "https://scanms.io.vn/assets/marketplace";
const campaigns = [
  { image: "hero-discovery-phone.webp", brand: "SCANMS", title: "Chọn sản phẩm hay, cùng KOC bạn thích.", detail: "Mua qua link giới thiệu của KOC.", query: "", sku: "" },
  { image: "hero-aura-windbreaker.webp", brand: "AURA ACTIVEWEAR", title: "Áo khoác chạy bộ siêu nhẹ", detail: "Gọn nhẹ khi vận động", query: "Áo khoác chạy bộ", sku: "FASH-WND03" },
  { image: "hero-greenbio-granola.webp", brand: "GREENBIO", title: "Granola hạt hữu cơ", detail: "Gợi ý cho bữa sáng", query: "Granola", sku: "HLTH-GRN01" },
  { image: "hero-lumiere-earbuds.webp", brand: "LUMIÈRE SMART LIVING", title: "Tai nghe Bluetooth", detail: "Chống ồn chủ động ANC", query: "Tai nghe Bluetooth", sku: "TECH-EAR02" },
];

export function MarketplaceBanners({ products, openProduct, openStores, browseProducts }: {
  products: readonly Product[]; openProduct(product: Product): void; openStores(): void; browseProducts(): void;
}) {
  const router = useRouter();
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const [focused, setFocused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);
  const pauseUntil = useRef(0);
  const carousel = useRef<ComponentRef<typeof ScrollView>>(null);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReducedMotion(value); });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReducedMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    if (!focused || reducedMotion || width <= 0) return;
    const timer = setInterval(() => {
      if (AppState.currentState !== "active" || Date.now() < pauseUntil.current) return;
      const next = (page + 1) % campaigns.length;
      carousel.current?.scrollTo({ x: next * width, animated: true });
      setPage(next);
    }, 5000);
    return () => clearInterval(timer);
  }, [focused, reducedMotion, width, page]);
  const resume = () => { pauseUntil.current = Date.now() + 5000; };
  const move = (offset: number) => {
    resume();
    const next = (page + offset + campaigns.length) % campaigns.length;
    carousel.current?.scrollTo({ x: next * width, animated: true });
    setPage(next);
  };
  return <View style={s.section}>
    <View style={s.viewport} onLayout={({ nativeEvent }) => {
      const measured = Math.round(nativeEvent.layout.width);
      if (measured !== width) { setWidth(measured); setPage(0); }
    }}>
      {width > 0 && <ScrollView ref={carousel} key={width} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        onTouchStart={() => { pauseUntil.current = Infinity; }} onTouchEnd={resume} onTouchCancel={resume}
        onScrollBeginDrag={() => { pauseUntil.current = Infinity; }} onScrollEndDrag={resume}
        onMomentumScrollEnd={({ nativeEvent }) => setPage(Math.max(0, Math.min(campaigns.length - 1, Math.round(nativeEvent.contentOffset.x / width))))}>
        {campaigns.map(campaign => <View key={campaign.image} style={{ width }}>
          <View style={s.banner}>
            <Image source={{ uri: `${assetRoot}/${campaign.image}` }} resizeMode="cover" style={s.backdrop} />
            <Image source={{ uri: bannerShade }} resizeMode="stretch" style={StyleSheet.absoluteFill} />
            <View style={s.copy}>
              <Text style={s.eyebrow}>{campaign.brand}</Text><View style={s.rule} />
              <Text style={s.headline}>{campaign.title}</Text><Text style={s.detail}>{campaign.detail}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Xem sản phẩm · ${campaign.title}`}
                style={({ pressed }) => [s.cta, pressed && s.pressed]} onPress={() => {
                  const product = products.find(item => item.sku === campaign.sku);
                  if (product) openProduct(product);
                  else router.push({ pathname: "/shop", params: { q: campaign.query } });
                }}><Text style={s.ctaText}>Xem sản phẩm</Text><Icon name="arrow-right" size={14} /></Pressable>
            </View>
          </View>
          {campaign.sku !== "" && <View style={s.shipping}><Icon name="truck" size={13} />
            <Text style={s.shippingText}><Text style={{ fontWeight: "700" }}>FREESHIP</Text> · Cho đơn đủ điều kiện</Text>
          </View>}
        </View>)}
      </ScrollView>}
      <View style={s.controls}>
        <Pressable accessibilityRole="button" accessibilityLabel="Banner trước" style={s.arrow} onPress={() => move(-1)}><Icon name="chevron-left" size={19} /></Pressable>
        <View style={s.pagination}>{campaigns.map((campaign, index) => <View key={campaign.image} style={[s.dot, index === page && s.activeDot]} />)}</View>
        <Pressable accessibilityRole="button" accessibilityLabel="Banner tiếp theo" style={s.arrow} onPress={() => move(1)}><Icon name="chevron-right" size={19} /></Pressable>
      </View>
    </View>
    <View style={s.shortcuts}>
      <CampaignShortcut image="hero-side-stores.webp" label="Xem gian hàng" onPress={openStores} />
      <CampaignShortcut image="hero-side-products.png" label="Khám phá sản phẩm" onPress={browseProducts} />
    </View>
  </View>;
}

function CampaignShortcut({ image, label, onPress }: { image: string; label: string; onPress(): void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.shortcut, pressed && s.pressed]}>
    <View style={s.shortcutPhoto}><Image source={{ uri: `${assetRoot}/${image}` }} resizeMode="cover" style={s.shortcutImage} /></View>
    <Text style={s.shortcutLabel}>{label}</Text>
  </Pressable>;
}

const s = StyleSheet.create({
  section: { gap: 10, width: "100%", maxWidth: 560, alignSelf: "center" },
  viewport: { borderRadius: 16, overflow: "hidden", backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.line },
  banner: { minHeight: 218, justifyContent: "center", overflow: "hidden", backgroundColor: colors.soft },
  backdrop: { position: "absolute", right: 0, top: 0, bottom: 0, width: "138%", height: "100%" },
  copy: { width: "49%", paddingLeft: 14, paddingRight: 6, paddingVertical: 16, gap: 8 },
  eyebrow: { fontSize: 9, lineHeight: 13, fontWeight: "700", color: colors.ink },
  rule: { width: 28, height: 2, backgroundColor: colors.brand },
  headline: { fontSize: 20, lineHeight: 23, fontWeight: "800", color: colors.ink },
  detail: { fontSize: 10, lineHeight: 15, color: colors.ink },
  cta: { alignSelf: "flex-start", flexDirection: "row", gap: 6, alignItems: "center", backgroundColor: colors.brand, paddingHorizontal: 10, paddingVertical: 8, minHeight: 40, borderRadius: 10 },
  ctaText: { flexShrink: 1, fontSize: 11, fontWeight: "700", color: colors.ink },
  shipping: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 34, paddingHorizontal: 14, backgroundColor: colors.canvas },
  shippingText: { fontSize: 9, color: colors.ink },
  controls: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  arrow: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  pagination: { flexDirection: "row", gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.brandBorder },
  activeDot: { backgroundColor: colors.strong },
  shortcuts: { flexDirection: "row", gap: 10 },
  shortcut: { flex: 1, borderRadius: 14, overflow: "hidden", backgroundColor: colors.soft, borderWidth: 1, borderColor: colors.brandBorder },
  shortcutPhoto: { aspectRatio: 1.6, overflow: "hidden" },
  shortcutImage: { position: "absolute", right: 0, top: 0, width: "200%", height: "100%" },
  shortcutLabel: { minHeight: 42, paddingHorizontal: 5, paddingVertical: 12, textAlign: "center", fontSize: 11, fontWeight: "600", color: colors.ink },
  pressed: { opacity: 0.75 },
});
