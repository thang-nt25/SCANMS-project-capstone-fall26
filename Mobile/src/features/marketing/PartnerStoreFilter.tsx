import { useQuery } from "@tanstack/react-query";
import { FilterTabs } from "../../components/RecordList";
import { ErrorNotice } from "../../components/ui";
import { cooperations } from "../../services/scanms";
import { useAuth } from "../auth/AuthProvider";
import { useState } from "react";

export interface PartnerStoreSelection { value: string; onChange(value: string): void }
export function usePartnerStoreSelection(selection?: PartnerStoreSelection, initialValue = "") {
  const [value, onChange] = useState(initialValue);
  return selection || { value, onChange };
}

export function PartnerStoreFilter({ value, onChange }: { value: string; onChange(value: string): void }) {
  const { session } = useAuth();
  const result = useQuery({
    queryKey: [session!.user.id, "partner-store-filter"],
    queryFn: ({ signal }) => cooperations("COLLABORATOR", undefined, signal),
  });
  const stores = new Map((result.data || []).map(item => [item.storeId, item.store?.name || "Cửa hàng đối tác"]));
  return <>
    <FilterTabs label="Cửa hàng" value={value} onChange={onChange} options={[
      { value: "", label: "Tất cả cửa hàng" }, ...Array.from(stores, ([id, name]) => ({ value: id, label: name })),
    ]} />
    <ErrorNotice error={result.error} retry={() => void result.refetch()} />
  </>;
}
