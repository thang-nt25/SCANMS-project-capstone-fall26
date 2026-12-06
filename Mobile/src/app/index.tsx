import { Redirect } from "expo-router";
import { useAuth } from "../features/auth/AuthProvider";

export default function EntryScreen() {
  const { session } = useAuth();
  return <Redirect href={session?.startKolOnboarding ? "/kol-onboarding" : session ? "/(private)/(tabs)" : "/shop"} />;
}
