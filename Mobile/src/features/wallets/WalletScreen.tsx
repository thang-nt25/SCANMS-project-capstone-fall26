import { Pressable, View } from "react-native";
import { colors } from "../../theme/tokens";
import { Icon } from "../../components/commerce";
import { BottomSheet } from "../../components/BottomSheet";
import { WalletLedgerRow, WithdrawSheet } from "./WalletActivity";
import { useEffect, useState } from "react";
import { BankAccountSheet, WalletPresentation } from "./WalletPresentation";
import { Text } from "react-native";
import { z } from "zod";
import {
  Badge,
  Button,
  Caption,
  Card,
  Empty,
  ErrorNotice,
  Field,
  PageControls,
  Screen,
  Title,
} from "../../components/ui";
import { money, statusText } from "../../types/contracts";
import {
  DetailLine,
  QueryState,
  amount,
  confirmAction,
  useActor,
  useCommand,
  useResource,
} from "../common/shared";
import { validateInput } from "../../utils/validate-input";
import { isSandboxPayout } from "../payouts/gateway-contract";
import { WithdrawalHistoryCard } from "./WithdrawalHistoryCard";
import { withdrawalStatusLabels, payoutDisplayCode } from "./withdrawal-presentation";
import { PayoutDocuments } from "./PayoutDocuments";
import { WalletTopUpPanel } from "./WalletTopUpPanel";
import { CustomerWithdrawalsPanel } from "./CustomerWithdrawalsPanel";
import { SelectField } from "../common/SelectField";
import { WalletSummarySchema, WithdrawalRecordSchema, ledgerLabels } from "./wallet-contracts";
import { useSuccessToast } from "../../components/SuccessToast";
const Wallet = WalletSummarySchema.extend({
  withdrawalTaxPolicy: WalletSummarySchema.shape.withdrawalTaxPolicy.extend({
    threshold: amount.transform(Number), rate: amount.transform(Number).refine(value => value >= 0 && value <= 1),
  }),
});
const Ledger = z.object({
  entries: z.array(
    z.object({
      id: z.string(),
      transactionType: z.string(),
      balanceBucket: z.string().optional(),
      referenceType: z.string().nullish(),
      referenceDetails: z.object({
        storeName: z.string().nullish(),
        orderCode: z.string().nullish(),
        topUpCode: z.string().nullish(),
      }).nullish(),
      amount,
      balanceBefore: amount,
      balanceAfter: amount,
      createdAt: z.string(),
    }),
  ),
  total: z.number(),
  limit: z.number(),
});
const Withdrawal = z.object({ requests: z.array(WithdrawalRecordSchema), total: z.number(), limit: z.number() });
export const WithdrawalInput = z.object({
  storeId: z.string().uuid(),
  amount: z
    .string()
    .regex(
      /^\d{1,13}(\.\d{1,2})?$/,
      "Nhập số tiền VNĐ, tối đa 2 chữ số thập phân.",
    )
    .refine((value) => Number(value) > 0, "Số tiền phải lớn hơn 0."),
});
export function WalletScreen({ initialTab = "summary" }: { initialTab?: "summary" | "history" } = {}) {
  const { user } = useActor(),
    command = useCommand(),
    koc = user.role === "COLLABORATOR";
  const toast = useSuccessToast();
  const disconnectBank = () => confirmAction("Ngừng dùng tài khoản nhận tiền?", "Bạn cần thiết lập lại tài khoản nhận tiền trước khi có thể rút thù lao.", () => {
    void command.execute("/wallets/me/bank-account", "DELETE", undefined, () => toast("Đã ngừng sử dụng tài khoản nhận tiền"));
  });
  const [page, setPage] = useState(1),
    [bank, setBank] = useState(false),
    [withdraw, setWithdraw] = useState(false),
    [storeId, setStoreId] = useState(""),
    [value, setValue] = useState("");
  const [tab, setTab] = useState<"summary" | "stores" | "history">(initialTab);
  const [requestStatus, setRequestStatus] = useState("");
  const [requestPage, setRequestPage] = useState(1);
  const [historyTab, setHistoryTab] = useState<"ledger" | "requests">("requests");
  const [showFilters, setShowFilters] = useState(false);
  const [searchDraft, setSearchDraft] = useState("");
  const [ledgerFilters, setLedgerFilters] = useState({ search: "", transactionType: "", balanceBucket: "", days: "" });
  const [requestDetail, setRequestDetail] = useState<z.infer<typeof Withdrawal>["requests"][number] | null>(null);
  const wallet = useResource("wallet", "/wallets/me", Wallet);
  const filterQuery = new URLSearchParams({ page: String(page), limit: "10" });
  for (const [key, value] of Object.entries(ledgerFilters)) {
    if (value) filterQuery.set(key, value);
  }
  const filterLedger = (patch: Partial<typeof ledgerFilters>) => {
    setPage(1);
    setLedgerFilters((current) => ({ ...current, ...patch }));
  };
  const ledger = useResource(
    "ledger",
    `/wallets/me/ledger?${filterQuery.toString()}`,
    Ledger,
    !koc || tab === "summary" || (tab === "history" && historyTab === "ledger"),
  );
  const requests = useResource(
    "withdrawals",
    `/wallets/withdrawals?page=${requestPage}&limit=10${requestStatus ? `&status=${encodeURIComponent(requestStatus)}` : ""}`,
    Withdrawal,
    koc,
  );
  useEffect(() => {
    if (!storeId && wallet.data?.stores.length) setStoreId(wallet.data.stores.find(item => item.isActive && Number(item.availableBalance) >= Number(wallet.data!.minimumWithdrawalAmount))?.storeId || "");
  }, [storeId, wallet.data]);
  const selected = wallet.data?.stores.find((item) => item.storeId === storeId);
  return (
    <Screen scroll>
      {!koc && <Title>Ví SCANMS</Title>}
      {user.role === "CUSTOMER" && <WalletTopUpPanel />}
      {koc && <View style={{ flexDirection: "row", gap: 8 }}>{([["summary", "Ví & rút tiền"], ["stores", "Nhãn hàng đối tác"], ["history", "Lịch sử"]] as const).map(([key, title]) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: tab === key }} onPress={() => setTab(key)} style={{ flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: tab === key ? colors.strong : colors.line, borderRadius: 12, backgroundColor: tab === key ? colors.soft : colors.white }}><Text style={{ fontSize: 12, fontWeight: "600", color: tab === key ? colors.ink : colors.muted }}>{title}</Text></Pressable>)}</View>}
      <QueryState
        loading={wallet.isLoading}
        error={wallet.error}
        retry={() => void wallet.refetch()}
      />
      {wallet.data && (
        <>
          {koc ? <WalletPresentation wallet={{ ...wallet.data, stores: wallet.data.stores.map(store => ({ ...store, logoUrl: store.logoUrl || wallet.data.cooperationStores?.find(partner => partner.storeId === store.storeId)?.logoUrl })) }} mode={tab === "stores" ? "stores" : "summary"} onHistory={() => { setHistoryTab("ledger"); setTab("history"); }} editBank={() => setBank(true)} disconnectBank={disconnectBank} busy={command.busy} /> : <Card>
            <DetailLine label="Số dư khả dụng" value={money(wallet.data.availableBalance)} />
            <DetailLine label="Đang tạm giữ" value={money(wallet.data.pendingBalance)} />
          </Card>}
          {!koc && wallet.data.stores.map((item) => <Card key={item.storeId}>
            <Title>{item.storeName}</Title>
            <Text>Khả dụng: {money(item.availableBalance)}</Text>
            <Caption>Tạm giữ: {money(item.pendingBalance)}</Caption>
          </Card>)}
          {koc && tab === "summary" && (
            <>
              <WalletPresentation wallet={wallet.data} mode="bank" editBank={() => setBank(true)} disconnectBank={disconnectBank} busy={command.busy} />
              {!wallet.data.canWithdraw && (
                <Caption>
                  Chưa đủ điều kiện rút: kiểm tra KYC, ngân hàng và số dư khả
                  dụng theo Shop.
                </Caption>
              )}
            </>
          )}
        </>
      )}
      {(!koc || tab === "history") && <>
      {(koc || user.role === "CUSTOMER") && <View style={{ flexDirection: "row", gap: 8 }}>{([["requests", koc ? "Lịch sử rút tiền" : "Yêu cầu rút tiền"], ["ledger", koc ? "Lịch sử giao dịch" : "Giao dịch"]] as const).map(([key, title]) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: historyTab === key }} onPress={() => setHistoryTab(key)} style={{ flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderBottomWidth: 2, borderBottomColor: historyTab === key ? colors.strong : colors.line }}><Text style={{ fontSize: 12, fontWeight: "600", color: historyTab === key ? colors.ink : colors.muted }}>{title}</Text></Pressable>)}</View>}
      {user.role === "CUSTOMER" && wallet.data && <View style={{ display: historyTab === "requests" ? "flex" : "none" }}>
        <CustomerWithdrawalsPanel balance={Number(wallet.data.availableBalance)} active={historyTab === "requests"} />
      </View>}
      {((!koc && user.role !== "CUSTOMER") || historyTab === "ledger") && <>
      {koc && <>
        <Button title={showFilters ? "Ẩn bộ lọc" : "Lọc giao dịch"} secondary onPress={() => setShowFilters(!showFilters)} />
        {showFilters && <Card>
          <Field label="Mã giao dịch hoặc mã đơn" value={searchDraft} onChangeText={setSearchDraft} maxLength={100}
            autoCapitalize="none" returnKeyType="search" onSubmitEditing={() => filterLedger({ search: searchDraft.trim() })} />
          <SelectField label="Loại giao dịch" compact value={ledgerFilters.transactionType}
            onChange={(transactionType) => filterLedger({ transactionType })}
            options={[{ value: "", label: "Tất cả loại giao dịch" }, ...["COMMISSION_PENDING", "COMMISSION_APPROVED", "PAYOUT_WITHDRAW", "REVERSAL", "PAYOUT_REJECT_REFUND"].map(value => ({ value, label: ledgerLabels[value] }))]} />
          <SelectField label="Ngăn ví" compact value={ledgerFilters.balanceBucket}
            onChange={(balanceBucket) => filterLedger({ balanceBucket })}
            options={[{ value: "", label: "Tất cả ngăn ví" }, { value: "AVAILABLE", label: "Khả dụng" }, { value: "PENDING", label: "Chờ đối soát" }, { value: "SHOPPING", label: "Ví mua sắm" }]} />
          <SelectField label="Khoảng thời gian" compact value={ledgerFilters.days}
            onChange={(days) => filterLedger({ days })}
            options={[{ value: "", label: "Toàn thời gian" }, ...[7, 30, 90].map(days => ({ value: String(days), label: `${days} ngày gần nhất` }))]} />
          <Button title="Tìm giao dịch" soft onPress={() => filterLedger({ search: searchDraft.trim() })} />
        </Card>}
      </>}
      <QueryState
        loading={ledger.isLoading}
        error={ledger.error}
        retry={() => void ledger.refetch()}
      />
      {ledger.data?.entries.length === 0 && <Empty />}
      {!!ledger.data?.entries.length && <View style={{ backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16, overflow: "hidden" }}>{ledger.data.entries.map((item, index) => <WalletLedgerRow key={item.id} item={item} last={index === ledger.data.entries.length - 1} />)}</View>}
      {ledger.data && <PageControls page={page} totalPages={Math.max(1, Math.ceil(ledger.data.total / ledger.data.limit))} loading={ledger.isFetching} onChange={setPage} />}
      </>}
      {koc && historyTab === "requests" && (
        <>
          <View style={{ gap: 10 }}><Text style={{ fontSize: 15, fontWeight: "700", color: colors.ink }}>Lịch sử rút tiền{requests.data ? ` · ${requests.data.total} yêu cầu` : ""}</Text><SelectField label="Lọc trạng thái yêu cầu rút" compact value={requestStatus} onChange={status => { setRequestStatus(status); setRequestPage(1); }} options={[{ value: "", label: "Tất cả trạng thái" }, ...Object.entries(withdrawalStatusLabels).map(([value, label]) => ({ value, label }))]} /></View>
          <QueryState
            loading={requests.isLoading}
            error={requests.error}
            retry={() => void requests.refetch()}
          />
          {requests.data?.requests.length === 0 && <Card><View style={{ alignItems: "center", paddingVertical: 20, gap: 8 }}><Icon name="credit-card" size={26} color={colors.strong} /><Text style={{ fontWeight: "600", color: colors.ink }}>Chưa có yêu cầu rút tiền</Text><Caption>Các yêu cầu bạn tạo sẽ được theo dõi tại đây.</Caption><Button title="Tạo yêu cầu rút" soft onPress={() => setTab("summary")} /></View></Card>}
          {requests.data?.requests.map(item => <WithdrawalHistoryCard key={item.id} item={item} open={() => setRequestDetail(item)} />)}
      {requests.data &&
      <PageControls
        page={requestPage}
        totalPages={Math.ceil(
          requests.data.total / requests.data.limit,
        )}
        loading={requests.isFetching}
        onChange={setRequestPage}
      />
      }
        </>
      )}
      </>}
      {requestDetail && (
        <BottomSheet title="Chi tiết yêu cầu rút" close={() => setRequestDetail(null)}>
          <Badge>{requestDetail.status === "APPROVED" && isSandboxPayout(requestDetail) ? "Hoàn tất · Sandbox" : statusText(requestDetail.status)}</Badge>
          <DetailLine label="Yêu cầu" value={money(requestDetail.amount)} />
          <DetailLine label="Phí vận hành" value={requestDetail.taxCalculated ? money(requestDetail.taxAmount) : "Chưa tính"} />
          <DetailLine label="Sau phí" value={requestDetail.taxCalculated ? money(requestDetail.netAmount) : "Chưa xác định"} />
          <DetailLine label="Nguồn thù lao" value={requestDetail.store?.name || "Toàn bộ ví khả dụng"} />
          <Caption>{payoutDisplayCode(requestDetail.id, requestDetail.createdAt)}</Caption>
          <Caption>Mã yêu cầu</Caption>
          <Text selectable style={{ color: colors.ink, fontSize: 12 }}>{requestDetail.id}</Text>
          {requestDetail.bankRefCode && <DetailLine label="Mã tham chiếu" value={requestDetail.bankRefCode} />}
          {requestDetail.processedAt && <Caption>Xử lý: {new Date(requestDetail.processedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</Caption>}
          {requestDetail.status === "APPROVED" && <PayoutDocuments key={requestDetail.id} payout={requestDetail} />}
        </BottomSheet>
      )}
      <ErrorNotice error={command.error} />
      {bank && (
        <BankAccountSheet
          current={wallet.data?.bankAccount}
          busy={command.busy}
          error={command.error}
          close={() => setBank(false)}
          save={(body) => void command.execute("/wallets/me/bank-account", "PUT", body, () => setBank(false))}
        />
      )}
      {(withdraw || (koc && tab === "summary" && wallet.data)) && (
        <WithdrawSheet inline={koc && tab === "summary"}
          stores={wallet.data?.stores || []}
          storeId={storeId} setStoreId={setStoreId} value={value} setValue={setValue}
          minimum={wallet.data?.minimumWithdrawalAmount || 0}
          policy={wallet.data?.withdrawalTaxPolicy || { threshold: 0, rate: 0 }}
          canWithdraw={wallet.data?.canWithdraw || false}
          busy={command.busy} error={command.error} close={() => setWithdraw(false)}
          submit={() =>
              confirmAction(
                "Xác nhận rút hoa hồng?",
                `Số tiền yêu cầu: ${money(value)}. Số tiền và phí chính thức được hệ thống xác nhận.`,
                () =>
                  void command.execute(
                    "/wallets/withdrawals",
                    "POST",
                    () => {
                      const input = validateInput(WithdrawalInput, {
                        storeId,
                        amount: value.trim(),
                      });
                      if (
                        Number(input.amount) <
                          Number(wallet.data!.minimumWithdrawalAmount) ||
                        Number(input.amount) >
                          Number(selected?.availableBalance ?? 0)
                      )
                        throw new Error(
                          "Số tiền ngoài hạn mức hoặc vượt số dư khả dụng của Shop.",
                        );
                      return { ...input, expectedFeeRate: String(wallet.data!.withdrawalTaxPolicy.rate) };
                    },
                    () => {
                      setWithdraw(false);
                      setValue("");
                    },
                  ),
              )
            }
        />
      )}
      {koc && tab === "summary" && <>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><Text style={{ fontWeight: "700", color: colors.ink }}>Giao dịch gần đây</Text><Button title={`Xem tất cả${ledger.data ? ` · ${ledger.data.total}` : ""}`} secondary onPress={() => { setHistoryTab("ledger"); setTab("history"); }} /></View>
        <QueryState loading={ledger.isLoading} error={ledger.error} retry={() => void ledger.refetch()} />
        {ledger.data?.entries.length === 0 && <Empty text="Chưa có giao dịch." />}
        {!!ledger.data?.entries.length && <Card>{ledger.data.entries.slice(0, 5).map((item, index, rows) => <WalletLedgerRow key={item.id} item={item} last={index === rows.length - 1} />)}</Card>}
      </>}
    </Screen>
  );
}
