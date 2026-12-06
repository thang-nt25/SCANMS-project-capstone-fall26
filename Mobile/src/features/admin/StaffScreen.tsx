import { useState } from "react";
import { View } from "react-native";
import { z } from "zod";
import { Button, Caption, Empty, ErrorNotice, Field, Screen } from "../../components/ui";
import { matchesVietnameseSearch, normalizeVietnameseSearch } from "../../utils/vietnamese-search";
import { roleLabels, RoleSchema } from "../../types/contracts";
import { CreateStoreSheet } from "./CreateStoreSheet";
import {
  CompactCommandForm as CommandForm,
  QueryState,
  confirmAction,
  useActor,
  useCommand,
  useResource,
  type CommandFormSpec,
} from "../common/shared";
import {
  ExpandableRecord,
  FilterTabs,
  InfoLine,
} from "../../components/RecordList";
const Staff = z.object({
  id: z.string(),
  fullName: z.string(),
  email: z.string(),
  phoneNumber: z.string().nullish(),
  role: RoleSchema,
  isActive: z.boolean(),
  stores: z.array(z.object({ id: z.string(), name: z.string() })).optional(),
});
const Store = z.object({
  id: z.string(),
  name: z.string(),
  ownerId: z.string().nullish(),
  categoryName: z.string().nullish(),
  isActive: z.boolean(),
});
export function StaffScreen() {
  const [tab, setTab] = useState("staff");
  const [search, setSearch] = useState("");
  const [createStore, setCreateStore] = useState(false);
  const staff = useResource("staff", "/users/staff", z.array(Staff)),
    stores = useResource("all-stores", "/stores/all-admin", z.array(Store));
  const { user } = useActor(),
    command = useCommand(),
    [form, setForm] = useState<CommandFormSpec | null>(null);
  const query = normalizeVietnameseSearch(search);
  const staffRows = staff.data?.filter(item =>
    matchesVietnameseSearch(query, item.fullName, item.email, item.phoneNumber, ...(item.stores ?? []).map(store => store.name)));
  const storeRows = stores.data?.filter(item =>
    matchesVietnameseSearch(query, item.name, item.categoryName, staff.data?.find(row => row.id === item.ownerId)?.fullName));
  const create = (role: "SHOP_MANAGER" | "SYSTEM_MANAGER") =>
    setForm({
      title: `Tạo ${roleLabels[role]}`,
      path: "/users/internal-staff",
      method: "POST",
      fields: [
        { key: "fullName", label: "Họ tên", maxLength: 150 },
        { key: "email", label: "Email", keyboardType: "email-address", maxLength: 254 },
        { key: "phoneNumber", label: "Số điện thoại (tùy chọn)", keyboardType: "phone-pad", maxLength: 20 },
        { key: "password", label: "Mật khẩu ban đầu", secret: true, maxLength: 128 },
        ...(role === "SHOP_MANAGER"
          ? [
              {
                key: "storeId",
                label: "Shop phân công",
                options: (stores.data || []).map((item) => ({
                  value: item.id,
                  label: item.name,
                })),
              },
            ]
          : []),
      ],
      schema: z
        .object({
          fullName: z.string().trim().min(1, "Nhập họ tên nhân sự.").max(150, "Họ tên tối đa 150 ký tự."),
          email: z.string().trim().email("Nhập địa chỉ email hợp lệ.").toLowerCase(),
          phoneNumber: z.string().trim().regex(/^(?:|\+?[0-9().\-\s]{8,20})$/, "Nhập số điện thoại hợp lệ.")
            .transform(value => value || undefined),
          password: z.string().min(6, "Mật khẩu ban đầu cần ít nhất 6 ký tự.").max(128, "Mật khẩu tối đa 128 ký tự.")
            .regex(/\S/, "Mật khẩu không được chỉ chứa khoảng trắng."),
          ...(role === "SHOP_MANAGER" ? { storeId: z.string().uuid("Chọn cửa hàng phụ trách.") } : {}),
        })
        .transform((body) => ({ ...body, role })),
    });
  return (
    <Screen scroll compact>
      <FilterTabs
        label="Quản lý nhân sự và gian hàng"
        value={tab}
        options={[
          { value: "staff", label: "Nhân sự" },
          { value: "stores", label: "Gian hàng" },
        ]}
        onChange={value => { setTab(value); setSearch(""); command.clearError(); }}
      />
      <Field label={tab === "staff" ? "Tìm nhân sự" : "Tìm gian hàng"}
        placeholder={tab === "staff" ? "Tên, email hoặc số điện thoại…" : "Tên cửa hàng, ngành hàng hoặc người phụ trách…"}
        value={search} onChangeText={setSearch} returnKeyType="search" />
      {tab === "staff" && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Button
            title="Thêm quản lý Shop"
            disabled={
              command.busy ||
              stores.isLoading ||
              Boolean(stores.error) ||
              !stores.data?.length
            }
            onPress={() => create("SHOP_MANAGER")}
          />
          <Button
            title="Thêm vận hành"
            disabled={command.busy}
            secondary
            onPress={() => create("SYSTEM_MANAGER")}
          />
        </View>
      )}
      <QueryState
        loading={staff.isLoading || stores.isLoading}
        error={staff.error || stores.error}
        retry={() => {
          void staff.refetch();
          void stores.refetch();
        }}
      />
      <ErrorNotice error={command.error} />
      <Caption>
        {tab === "staff"
          ? `${staffRows?.length ?? "—"} nhân sự`
          : `${storeRows?.length ?? "—"} gian hàng`}{" "}
        · Bấm một mục để xem và quản lý
      </Caption>
      {(tab === "staff" ? staffRows : storeRows)?.length === 0 &&
        <Empty text={query ? "Không tìm thấy kết quả phù hợp." : "Danh sách chưa có dữ liệu."} />}
      {tab === "staff" &&
        staffRows?.map((item) => (
          <ExpandableRecord
            key={item.id}
            title={item.fullName}
            subtitle={item.email}
            meta={roleLabels[item.role]}
            badge={item.isActive ? "Đang hoạt động" : "Đã khóa"}
            icon="user"
            disabled={command.busy}
          >
            <InfoLine label="Email" value={item.email} />
            <InfoLine label="Vai trò" value={roleLabels[item.role]} />
            {item.stores?.map((store) => (
              <Caption key={store.id}>{store.name}</Caption>
            ))}
            {item.id !== user.id && item.role !== "SYSTEM_ADMIN" && (
              <Button
                title={item.isActive ? "Khóa tài khoản" : "Mở khóa tài khoản"}
                secondary
                loading={command.busy}
                onPress={() =>
                  confirmAction(
                    "Thay đổi trạng thái tài khoản?",
                    item.fullName,
                    () =>
                      void command.execute(
                        `/users/${item.id}/toggle-status`,
                        "PATCH",
                        { isActive: !item.isActive },
                      ),
                  )
                }
              />
            )}
          </ExpandableRecord>
        ))}
      {tab === "stores" && (
        <Button
          title="Tạo cửa hàng nội bộ"
          onPress={() => setCreateStore(true)}
        />
      )}
      {tab === "stores" &&
        storeRows?.map((item) => (
          <ExpandableRecord
            key={item.id}
            title={item.name}
            subtitle={
              staff.data?.find((row) => row.id === item.ownerId)?.fullName ||
              "Chưa có thông tin người phụ trách"
            }
            badge={item.isActive ? "Đang hoạt động" : "Tạm ngừng"}
            icon="shopping-bag"
            disabled={command.busy}
          >
            <Button
              title="Thay đổi chủ Shop phụ trách"
              secondary
              onPress={() =>
                setForm({
                  title: "Cập nhật người phụ trách gian hàng",
                  path: `/stores/admin/${item.id}`,
                  method: "PUT",
                  fields: [
                    {
                      key: "ownerId",
                      label: "Chủ Shop mới (thay đổi quyền sở hữu)",
                      initial: item.ownerId || "",
                      options: (staff.data || [])
                        .filter(
                          (row) => row.role === "SHOP_MANAGER" && row.isActive,
                        )
                        .map((row) => ({
                          value: row.id,
                          label: `${row.fullName} · ${row.email}`,
                        })),
                    },
                  ],
                  schema: z.object({ ownerId: z.string().uuid() }),
                })
              }
            />
            <Button
              title={
                item.isActive ? "Tạm ngừng gian hàng" : "Kích hoạt gian hàng"
              }
              secondary
              loading={command.busy}
              onPress={() =>
                confirmAction(
                  "Thay đổi trạng thái gian hàng?",
                  item.name,
                  () =>
                    void command.execute(
                      `/stores/admin/${item.id}/toggle-status`,
                    ),
                )
              }
            />
          </ExpandableRecord>
        ))}
      {form && <CommandForm spec={form} close={() => setForm(null)} />}
      {createStore && <CreateStoreSheet close={() => setCreateStore(false)} />}
    </Screen>
  );
}
