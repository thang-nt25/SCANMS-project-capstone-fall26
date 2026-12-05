import { useState } from "react";
import { Text, View } from "react-native";
import { z } from "zod";
import { BottomSheet } from "../../components/BottomSheet";
import { Avatar } from "../../components/commerce";
import { Button, Card, Caption, Empty, ErrorNotice, Field } from "../../components/ui";
import { useSuccessToast } from "../../components/SuccessToast";
import { useMobileNavigation } from "../../navigation/router";
import type { Cooperation } from "../../types/contracts";
import { QueryState, useCommand, useResource } from "../common/shared";
import { colors } from "../../theme/tokens";

const Stores = z.array(z.object({
  id: z.string(), name: z.string(), logoUrl: z.string().nullish(), description: z.string().nullish(),
}));

export function usePartnerStores() {
  return useResource("partner-stores", "/stores/marketplace", Stores);
}

export function DiscoverPartnerStores({ relationships, close, onRequested }: {
  relationships: Cooperation[]; close(): void; onRequested(): void;
}) {
  const [search, setSearch] = useState("");
  const stores = usePartnerStores();
  const command = useCommand();
  const navigation = useMobileNavigation();
  const toast = useSuccessToast();
  const visible = (stores.data || []).filter(store => store.name.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")));
  return <BottomSheet title="Khám phá cửa hàng" close={() => { if (!command.busy) close(); }}>
    <Field label="Tìm tên cửa hàng" value={search} onChangeText={setSearch} />
    <QueryState loading={stores.isLoading} error={stores.error} retry={() => void stores.refetch()} />
    <ErrorNotice error={command.error} />
    {stores.data && !visible.length && <Empty text="Không tìm thấy cửa hàng." />}
    {visible.map(store => {
      const relation = relationships.find(item => item.storeId === store.id);
      return <Card key={store.id}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Avatar uri={store.logoUrl} name={store.name} size={40} />
          <Text style={{ flex: 1, color: colors.ink, fontWeight: "700" }}>{store.name}</Text>
        </View>
        {!!store.description && <Caption>{store.description}</Caption>}
        <Button title="Xem cửa hàng" secondary disabled={command.busy} onPress={() => {
          close();
          navigation.navigate("Business", { feature: "storefront", storeId: store.id });
        }} />
        {relation?.status === "APPROVED" ? <Caption>Đang hợp tác</Caption> :
          relation?.status === "PENDING" ? <Caption>{relation.requestedByKol ? "Chờ shop phản hồi" : "Shop đã gửi lời mời"}</Caption> :
            <Button title="Gửi đề nghị hợp tác" disabled={command.busy} onPress={() => void command.execute(
              "/store-collaborators/request", "POST", { storeId: store.id }, () => {
                onRequested();
                close();
                toast("Đã gửi đề nghị hợp tác");
              },
            )} />}
      </Card>;
    })}
  </BottomSheet>;
}
