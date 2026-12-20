import { Stack } from "expo-router";
import { PolicyNoticeModal } from "../../features/account/PolicyNoticeModal";
import { StoreScope } from "../../features/auth/StoreScope";
import { useAuth } from "../../features/auth/AuthProvider";
import { RoutePayloadProvider } from "../../navigation/router";
import { ChatProvider } from "../../services/realtime/ChatProvider";
import { colors } from "../../theme/tokens";
import { ChatBackButton } from "../../features/chat/ChatBackButton";
import { canShop } from "../../features/catalog/public-shop-intent";

export default function PrivateLayout() {
  const { session } = useAuth();
  if (!session) return null;
  const role = session.user.role,
    reviewer = role === "SYSTEM_MANAGER" || role === "SYSTEM_ADMIN";
  const partner = role === "SHOP_MANAGER" || role === "COLLABORATOR";
  return (
    <StoreScope key={`${session.user.id}:${role}`}>
      <RoutePayloadProvider>
        <ChatProvider>
          {(reviewer || partner) && <PolicyNoticeModal />}
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.white },
              headerTintColor: colors.ink,
              headerShadowVisible: false,
              headerTitleStyle: { fontSize: 17, fontWeight: "600" },
              contentStyle: { backgroundColor: colors.canvas },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Protected guard={partner}>
              <Stack.Screen name="tools" options={{ title: "Tất cả công cụ" }} />
            </Stack.Protected>
            <Stack.Screen
              name="account-settings"
              options={{ title: "Thiết lập tài khoản" }}
            />
            <Stack.Screen
              name="business"
              options={{ title: "Nghiệp vụ SCANMS" }}
            />
            <Stack.Protected
              guard={session.bootstrap.capabilities.includes("chat")}
            >
              <Stack.Screen
                name="conversations"
                options={{
                  title: "Tin nhắn",
                  headerLeft: () => <ChatBackButton />,
                }}
              />
            </Stack.Protected>
            <Stack.Protected guard={role === "SYSTEM_ADMIN"}>
              <Stack.Screen
                name="vip-exceptions"
                options={{ title: "Ngoại lệ VIP" }}
              />
            </Stack.Protected>
            <Stack.Protected guard={canShop(role)}>
              <Stack.Screen name="checkout" options={{ title: "Thanh toán" }} />
              <Stack.Screen name="customer-product" options={{ title: "Sản phẩm" }} />
              <Stack.Screen name="shopping-cart" options={{ title: "Giỏ hàng" }} />
              <Stack.Screen name="shopping-orders" options={{ title: "Đơn mua" }} />
            </Stack.Protected>
            <Stack.Protected guard={!reviewer}>
              <Stack.Screen
                name="product"
                options={{ title: "Thông tin sản phẩm" }}
              />
            </Stack.Protected>
            <Stack.Screen name="order" options={{ title: "Chi tiết đơn" }} />
            <Stack.Protected
              guard={session.bootstrap.capabilities.includes("chat")}
            >
              <Stack.Screen
                name="conversation"
                options={{
                  title: "Trao đổi",
                  headerLeft: () => <ChatBackButton />,
                }}
              />
            </Stack.Protected>
            <Stack.Protected guard={role === "SHOP_MANAGER"}>
              <Stack.Screen
                name="product-editor"
                options={{ title: "Thêm sản phẩm" }}
              />
              <Stack.Screen
                name="ai-matching"
                options={{ title: "Gợi ý KOL" }}
              />
            </Stack.Protected>
            <Stack.Protected guard={partner}>
              <Stack.Screen
                name="vip-deals"
                options={{ title: "Thỏa thuận VIP" }}
              />
              <Stack.Screen
                name="deal-editor"
                options={{ title: "Đề nghị VIP" }}
              />
            </Stack.Protected>
            <Stack.Protected guard={reviewer}>
              <Stack.Screen
                name="product-review"
                options={{ title: "Kiểm duyệt sản phẩm" }}
              />
            </Stack.Protected>
          </Stack>
        </ChatProvider>
      </RoutePayloadProvider>
    </StoreScope>
  );
}
