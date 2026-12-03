import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QueryClientProvider, focusManager } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";
import { AuthProvider, useAuth } from "../features/auth/AuthProvider";
import { queryClient } from "../services/query-client";
import { Button, ErrorNotice, Loading, Screen } from "../components/ui";
import { colors } from "../theme/tokens";
import { useFonts } from "expo-font";
import Feather from "@expo/vector-icons/Feather";
import { SuccessToastProvider } from "../components/SuccessToast";

function SessionRoutes() {
  const { session, restoring, restoreError, restore, logout } = useAuth();
  if (restoring)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (restoreError)
    return (
      <Screen scroll>
        <ErrorNotice error={restoreError} retry={() => void restore()} />
        <Button title="Đăng xuất phiên cũ" onPress={() => void logout()} />
      </Screen>
    );
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.canvas },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="login" />
      <Stack.Screen name="shop" options={{ headerShown: true, title: "Trang chủ mua sắm", headerTintColor: colors.ink }} />
      <Stack.Screen name="shop-product" options={{ headerShown: true, title: "Thông tin sản phẩm", headerTintColor: colors.ink }} />
      <Stack.Protected guard={!session}>
        <Stack.Screen name="register" />
      </Stack.Protected>
      <Stack.Screen name="tracking" options={{ headerShown: true, title: "Tra cứu đơn hàng" }} />
      <Stack.Protected guard={Boolean(session?.startKolOnboarding)}>
        <Stack.Screen name="kol-onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(session) && !session?.startKolOnboarding}>
        <Stack.Screen name="(private)" />
      </Stack.Protected>
    </Stack>
  );
}
export default function RootLayout() {
  useEffect(() => {
    focusManager.setFocused(AppState.currentState === "active");
    const subscription = AppState.addEventListener("change", state => {
      focusManager.setFocused(state === "active");
    });
    return () => subscription.remove();
  }, []);
  const [fontsLoaded, fontError] = useFonts(Feather.font);
  if (!fontsLoaded && !fontError)
    return (
      <SafeAreaProvider>
        <Screen>
          <Loading />
        </Screen>
      </SafeAreaProvider>
    );
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SuccessToastProvider><SessionRoutes /></SuccessToastProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
