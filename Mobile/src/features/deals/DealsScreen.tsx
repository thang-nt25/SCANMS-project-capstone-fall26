import { useEffect, useRef, useState } from "react";
import * as Clipboard from "expo-clipboard";
import { Pressable, SectionList, Text, View } from "react-native";
import { BottomSheet } from "../../components/BottomSheet";
import { Icon } from "../../components/commerce";
import { useSuccessToast } from "../../components/SuccessToast";
import {
  d,
  DealProduct,
  DealMetric,
  dealScope,
  dealDate,
} from "./deal-presentation";
import { useQuery } from "@tanstack/react-query";
import { useMobileNavigation } from "../../navigation/router";
import { deals, dealState, exceptions } from "../../services/scanms";
import { api } from "../../services/api";
import { useAuth } from "../auth/AuthProvider";
import { useStoreScope } from "../auth/StoreScope";
import { useCooperations } from "../cooperation/useCooperations";
import { SelectField } from "../common/SelectField";
import { useOperation } from "../../hooks/useOperation";
import {
  Badge,
  Button,
  Caption,
  Empty,
  ErrorNotice,
  Field,
  Loading,
  Screen,
} from "../../components/ui";
import { FilterTabs } from "../../components/RecordList";
import { statusText, type Deal } from "../../types/contracts";
import { canRespondToDeal, dealKpiDisplay } from "./deal-policy";
import { validDealCouponTerms } from "./deal-coupon-policy";
import { PartnerStoreFilter, usePartnerStoreSelection, type PartnerStoreSelection } from "../marketing/PartnerStoreFilter";
import { groupByStore } from "../marketing/store-groups";
import { matchesVietnameseSearch, normalizeVietnameseSearch } from "../../utils/vietnamese-search";

export function DealsScreen({
  exceptionQueue = false,
  dealId,
  storeId: initialStoreId,
  collaboratorId,
  storeSelection,
}: {
  exceptionQueue?: boolean;
  dealId?: string;
  storeId?: string;
  collaboratorId?: string;
  storeSelection?: PartnerStoreSelection;
}) {
  const { session } = useAuth(),
    operation = useOperation();
  const navigation = useMobileNavigation();
  const toast = useSuccessToast();
  const [selected, setSelected] = useState<Deal | null>(null),
    [note, setNote] = useState(""),
    [discount, setDiscount] = useState("5"),
    [budget, setBudget] = useState("1000000");
  const [filter, setFilter] = useState("all");
  const [exceptionTab, setExceptionTab] = useState("pending");
  const [exceptionSearch, setExceptionSearch] = useState("");
  const role = session!.user.role;
  const canOpenExceptions = !exceptionQueue || role === "SYSTEM_ADMIN";
  const shop = role === "SHOP_MANAGER";
  const { store } = useStoreScope();
  const cooperation = useCooperations(store?.id, !exceptionQueue);
  const [partnerFilter, setPartnerFilter] = useState("");
  const partners = (cooperation.data || []).map(item => ({
    value: shop ? item.collaboratorId : item.storeId,
    label: shop ? item.collaborator?.fullName || item.collaborator?.email || "KOL/KOC" : item.store?.name || "Cửa hàng đối tác",
  }));
  const { value: storeId, onChange: setStoreId } = usePartnerStoreSelection(storeSelection, initialStoreId);
  const openedDeal = useRef<string | undefined>(undefined);
  const result = useQuery({
    queryKey: exceptionQueue ? [session!.user.id, "exceptions", exceptionTab] : [session!.user.id, "deals"],
    queryFn: ({ signal }) =>
      exceptionQueue ? exceptions(signal, exceptionTab) : deals(role, signal),
    refetchInterval: 15000,
    enabled: canOpenExceptions,
  });
  const state = useQuery({
    queryKey: [session!.user.id, "deal-state", selected?.id],
    queryFn: () => dealState(selected!.id),
    enabled: Boolean(selected),
    refetchInterval: 10000,
  });
  useEffect(() => {
    const item = result.data?.find((deal) => deal.id === dealId);
    if (item && openedDeal.current !== dealId) {
      setSelected(item);
      openedDeal.current = dealId;
    }
  }, [dealId, result.data]);
  const decide = (approve: boolean) =>
    operation.run(
      async () => {
        if (!selected) return;
        if (exceptionQueue) {
          if (note.trim().length < 10)
            throw new Error("Lý do duyệt ngoại lệ cần ít nhất 10 ký tự.");
          await api.request(
            `/affiliate-deals/${selected.id}/exception-review`,
            {
              method: "PATCH",
              body: { approve, note: note.trim() },
              timeout: 95000,
            },
          );
        } else {
          if (!approve && note.trim().length < 5)
            throw new Error("Nhập lý do từ chối ít nhất 5 ký tự.");
          if (
            approve &&
            role === "SHOP_MANAGER" &&
            !validDealCouponTerms(discount, budget)
          )
            throw new Error("Kiểm tra mức giảm coupon và ngân sách.");
          await api.request(
            `/affiliate-deals/${selected.id}/${approve ? "approve" : "reject"}`,
            {
              method: "PATCH",
              body: approve
                ? role === "SHOP_MANAGER"
                  ? {
                      discountPercent: Number(discount),
                      budgetTotal: Number(budget),
                    }
                  : {}
                : { reason: note.trim() },
              timeout: 95000,
            },
          );
        }
      },
      async () => {
        setSelected(null);
        await result.refetch();
      },
    );
  const exceptionQuery = normalizeVietnameseSearch(exceptionSearch);
  const rows = (result.data || []).filter(deal => {
    if (exceptionQueue && !matchesVietnameseSearch(exceptionQuery, deal.store?.name, deal.collaborator?.fullName, deal.product?.title, deal.salesCommitment)) return false;
    const scopedStore = storeId || (shop ? store?.id : undefined);
    if (scopedStore && deal.storeId !== scopedStore) return false;
    if (partnerFilter && (shop ? deal.collaboratorId : deal.storeId) !== partnerFilter) return false;
    if (collaboratorId && deal.collaboratorId !== collaboratorId) return false;
    const pending = deal.status === "PENDING" || deal.status === "PENDING_ADMIN_APPROVAL";
    return filter === "all" || (filter === "pending" ? pending : !pending);
  }).sort((a, b) => (Date.parse(b.updatedAt || b.createdAt || "") || 0) - (Date.parse(a.updatedAt || a.createdAt || "") || 0));
  const groups = role === "COLLABORATOR" ? groupByStore(rows, item => item.store) : role === "SHOP_MANAGER"
    ? groupByStore(rows, item => ({ id: item.collaborator?.id, name: item.collaborator?.fullName || "KOL/KOC" }))
    : [{ id: "all", name: "", items: rows }];
  if (!canOpenExceptions) return <Screen scroll><Caption>Chỉ Quản trị hệ thống được duyệt thỏa thuận đặc cách.</Caption></Screen>;
  return (
    <Screen>
      <View style={{ padding: 12, gap: 10 }}>
        {shop && !exceptionQueue && !collaboratorId && partners.length > 0 && <SelectField
          label={shop ? "KOL/KOC" : "Cửa hàng"}
          value={partnerFilter}
          options={[{ value: "", label: "Tất cả đối tác" }, ...partners]}
          onChange={setPartnerFilter}
        />}
        {exceptionQueue && (
          <>
            <Caption>Đề nghị trên 16% cần Admin độc lập phê duyệt.</Caption>
            <Field label="Tìm thỏa thuận" placeholder="Tên KOL, cửa hàng hoặc sản phẩm…"
              value={exceptionSearch} onChangeText={setExceptionSearch} returnKeyType="search" />
            <FilterTabs label="Trạng thái đặc cách" value={exceptionTab} onChange={setExceptionTab} options={[
              { value: "pending", label: "Chờ duyệt" },
              { value: "approved", label: "Đã duyệt" },
              { value: "rejected", label: "Từ chối" },
            ]} />
          </>
        )}
        {role === "COLLABORATOR" && !exceptionQueue && (
          <>
          <PartnerStoreFilter value={storeId} onChange={setStoreId} />
          <View style={[d.row, { justifyContent: "flex-end" }]}>
            <Pressable
              accessibilityRole="button"
              style={d.action}
              onPress={() => navigation.navigate("DealEditor", storeId || partnerFilter ? { storeId: storeId || partnerFilter } : undefined)}
            >
              <Icon name="plus" size={17} />
              <Text style={d.actionText}>Đề xuất VIP</Text>
            </Pressable>
          </View>
          </>
        )}
      </View>
      {!exceptionQueue && <FilterTabs label="Trạng thái thỏa thuận" value={filter} onChange={setFilter} options={[
        { value: "all", label: "Tất cả" },
        { value: "pending", label: "Chờ xử lý" },
        { value: "handled", label: "Đã xử lý" },
      ]} />}
      <ErrorNotice error={result.error} retry={() => void result.refetch()} />
      {result.isLoading ? (
        <Loading />
      ) : (
        <SectionList
          sections={groups.map(group => ({ key: group.id, title: group.name, data: group.items }))}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => section.title ? <Text style={[d.name, { paddingHorizontal: 12, paddingVertical: 6 }]}>{section.title}</Text> : null}
          keyExtractor={(row) => row.id}
          refreshing={result.isRefetching}
          onRefresh={() => void result.refetch()}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={!result.error ? <Empty text={exceptionQueue && exceptionQuery ? "Không tìm thấy thỏa thuận phù hợp." : undefined} /> : undefined}
          renderItem={({ item }) => (
            <View style={d.card}>
              <DealProduct
                title={item.product?.title || "Thỏa thuận VIP"}
                imageUrl={item.product?.imageUrl}
                store={item.store?.name}
                subtitle={
                  role === "COLLABORATOR"
                    ? undefined
                    : item.collaborator?.fullName || undefined
                }
              />
              <View style={[d.row, { justifyContent: "space-between" }]}>
                <Badge>{statusText(item.status)}</Badge>
                <Text style={d.tiny}>{dealScope(item)}</Text>
              </View>
              <View style={d.row}>
                <DealMetric
                  label={
                    item.approvedCommissionRate != null
                      ? "Tỷ lệ được duyệt"
                      : "Tỷ lệ đề nghị"
                  }
                  value={`${item.approvedCommissionRate ?? item.proposedCommissionRate}%`}
                />
                <DealMetric {...dealKpiDisplay(item)} />
              </View>
              {item.commitmentDays != null && (
                <Text style={d.tiny}>
                  {item.commitmentStartedAt
                    ? "Kỳ cam kết:"
                    : "Thời hạn đề nghị:"}{" "}
                  {item.commitmentDays} ngày
                  {item.commitmentEndsAt
                    ? ` · Đến ${dealDate(item.commitmentEndsAt)}`
                    : " · Chưa bắt đầu"}
                </Text>
              )}
              <Button
                title="Chi tiết thỏa thuận"
                secondary
                onPress={() => {
                  operation.clearError();
                  setNote("");
                  setSelected(item);
                }}
              />
            </View>
          )}
        />
      )}
      {selected && (
        <BottomSheet
          title="Chi tiết thỏa thuận VIP"
          close={() => {
            if (!operation.busy) setSelected(null);
          }}
        >
          <DealProduct
            title={selected.product?.title || "Thỏa thuận VIP"}
            imageUrl={selected.product?.imageUrl}
            store={selected.store?.name}
          />
          <Badge>
            {statusText(state.data?.status || selected?.status || "")}
          </Badge>
          <View style={d.row}>
            <DealMetric
              label="Tỷ lệ đề nghị"
              value={`${selected.proposedCommissionRate}%`}
            />
            <DealMetric {...dealKpiDisplay(selected)} />
          </View>
          <View style={d.section}>
            <Text style={d.name}>Phạm vi & thời hạn</Text>
            <Text style={d.note}>{dealScope(selected)}</Text>
            {selected.commitmentDays != null && (
              <Text style={d.note}>
                {selected.commitmentStartedAt
                  ? "Kỳ cam kết"
                  : "Thời hạn đề nghị"}
                : {selected.commitmentDays} ngày
              </Text>
            )}
            <Text style={d.tiny}>
              {selected.commitmentStartedAt
                ? `Bắt đầu: ${dealDate(selected.commitmentStartedAt)}`
                : "Chưa bắt đầu tính thời hạn · Chờ duyệt đầy đủ"}
            </Text>
            <Text style={d.tiny}>
              Hạn cam kết:{" "}
              {selected.commitmentEndsAt
                ? dealDate(selected.commitmentEndsAt)
                : "Chưa có hạn được ghi nhận"}
            </Text>
            {selected.createdAt && (
              <Text style={d.tiny}>
                Ngày đề nghị: {dealDate(selected.createdAt)}
              </Text>
            )}
            {(state.data?.closedAt || selected.closedAt) && (
              <Text style={d.tiny}>
                Đã đóng: {dealDate(state.data?.closedAt || selected.closedAt)}
              </Text>
            )}
          </View>
          {state.data?.exceptionNote && (
            <View style={d.soft}>
              <Text style={d.name}>Ghi chú xét duyệt</Text>
              <Text style={d.note}>{state.data.exceptionNote}</Text>
            </View>
          )}
          <View style={d.soft}>
            <Text style={d.name}>Kế hoạch hợp tác</Text>
            <Text style={d.note}>
              {selected.salesCommitment ||
                "Chưa có nội dung kế hoạch được lưu."}
            </Text>
          </View>
          {state.data?.status === "APPROVED" && (
            <>
              <Caption>
                Thù lao được duyệt:{" "}
                {state.data.approvedCommissionRate ??
                  selected?.approvedCommissionRate}
                %
              </Caption>
              {state.data.shortUrl && (
                <>
                  <Text selectable>{state.data.shortUrl}</Text>
                  <Button
                    title="Sao chép link VIP"
                    secondary
                    disabled={operation.busy}
                    onPress={() =>
                      void operation.run(async () => {
                        await Clipboard.setStringAsync(state.data!.shortUrl!);
                        toast("Đã sao chép link VIP");
                      })
                    }
                  />
                </>
              )}
              {state.data.vipVoucherCode && (
                <View style={d.section}>
                  <Text style={d.tiny}>Mã độc quyền</Text>
                  <Text selectable style={d.name}>
                    {state.data.vipVoucherCode}
                  </Text>
                  <Button
                    title="Sao chép mã"
                    secondary
                    disabled={operation.busy}
                    onPress={() =>
                      void operation.run(async () => {
                        await Clipboard.setStringAsync(
                          state.data!.vipVoucherCode!,
                        );
                        toast("Đã sao chép mã VIP");
                      })
                    }
                  />
                </View>
              )}
            </>
          )}
          <ErrorNotice
            error={state.error || operation.error}
            retry={() => void state.refetch()}
          />
          {!state.isLoading &&
            !state.error &&
            ((exceptionQueue &&
              state.data?.status === "PENDING_ADMIN_APPROVAL") ||
              canRespondToDeal(
                role,
                state.data?.status || "",
                state.data?.initiatorRole,
              )) && (
              <>
                <Field
                  label={
                    exceptionQueue
                      ? "Lý do quyết định (ít nhất 10 ký tự)"
                      : "Lý do nếu từ chối"
                  }
                  value={note}
                  onChangeText={setNote}
                  multiline
                  editable={!operation.busy}
                />
                {!exceptionQueue && role === "SHOP_MANAGER" && (
                  <>
                    <Field
                      label="Giảm giá coupon (%)"
                      value={discount}
                      onChangeText={setDiscount}
                      keyboardType="numeric"
                    />
                    <Field
                      label="Ngân sách coupon (đ)"
                      value={budget}
                      onChangeText={setBudget}
                      keyboardType="numeric"
                    />
                  </>
                )}
                <Button
                  title="Chấp nhận"
                  loading={operation.busy}
                  onPress={() => void decide(true)}
                />
                <Button
                  title="Từ chối"
                  secondary
                  disabled={operation.busy}
                  onPress={() => void decide(false)}
                />
              </>
            )}
          {state.isLoading && <Loading />}
          <Button
            title="Đóng"
            secondary
            disabled={operation.busy}
            onPress={() => setSelected(null)}
          />
        </BottomSheet>
      )}
    </Screen>
  );
}
