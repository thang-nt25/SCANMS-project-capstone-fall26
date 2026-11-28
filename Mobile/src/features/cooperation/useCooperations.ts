import { useQuery } from "@tanstack/react-query";
import { cooperations } from "../../services/scanms";
import { useAuth } from "../auth/AuthProvider";

export function useCooperations(storeId?: string, enabled = true) {
  const { session } = useAuth();
  const user = session!.user;
  const shop = user.role === "SHOP_MANAGER";
  const scope = shop ? storeId : undefined;
  return useQuery({
    queryKey: [user.id, "cooperation", scope],
    queryFn: ({ signal }) => cooperations(user.role, scope, signal),
    enabled: enabled && (user.role === "COLLABORATOR" || (shop && Boolean(scope))),
    refetchInterval: 15000,
  });
}
