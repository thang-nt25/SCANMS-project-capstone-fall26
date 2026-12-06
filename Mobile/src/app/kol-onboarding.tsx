import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../features/auth/AuthProvider";
import { StoreScope } from "../features/auth/StoreScope";
import { KycScreen } from "../features/kyc/KycScreen";
import { colors } from "../theme/tokens";

export default function KolOnboardingRoute() {
  const { finishKolOnboarding } = useAuth();
  return (
    <StoreScope>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }}>
        <KycScreen finishRegistration={finishKolOnboarding} />
      </SafeAreaView>
    </StoreScope>
  );
}
