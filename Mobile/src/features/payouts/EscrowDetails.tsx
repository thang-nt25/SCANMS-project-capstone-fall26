import { useState } from "react";
import { View, Text } from "react-native";
import type { z } from "zod";
import { BottomSheet } from "../../components/BottomSheet";
import { ProductPhoto } from "../../components/ProductPhoto";
import { Badge, Button, Caption, Card, PageControls, Title } from "../../components/ui";
import { money } from "../../types/contracts";
import { colors } from "../../theme/tokens";
import { DetailLine, QueryState, useResource } from "../common/shared";
import { EscrowMovements, type EscrowRow, incomeLabels, escrowAmounts } from "./escrow-contract";

export function EscrowProducts({ row }: { row: z.infer<typeof EscrowRow> }) {
  return <>{row.order.orderItems?.map(line => <View key={line.id} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 8 }}>
    <ProductPhoto uri={line.product.imageUrl} resizeMode="contain" style={{ width: 44, height: 48, borderRadius: 8 }} />
    <View style={{ flex: 1, gap: 4 }}><Text style={{ color: colors.ink, fontWeight: "600" }}>{line.product.title}</Text>
      <Caption>{line.variant?.name || "Không có biến thể"} · ×{line.quantity}</Caption>
      {line.incomeState && <Text style={{ fontSize: 11, color: line.incomeState === "REFUNDED" ? colors.danger : colors.strong }}>{incomeLabels[line.incomeState] || line.incomeState}</Text>}
      {line.incomeState === "PARTIALLY_REFUNDED" && <Caption>Còn tính {line.remainingQuantity}/{line.quantity} sản phẩm</Caption>}
    </View><Text style={{ color: colors.ink, fontVariant: ["tabular-nums"], fontSize: 12 }}>{money(line.unitPrice)}</Text>
  </View>)}</>;
}

export function EscrowDetails({ row, close }: { row: z.infer<typeof EscrowRow>; close(): void }) {
  const [page, setPage] = useState(1);
  const result = useResource("escrow-movements", `/admin/payouts/escrow/${row.id}/movements?page=${page}`, EscrowMovements);
  const amounts = escrowAmounts(row), report = result.data;
  const date = (value: string) => new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  return <BottomSheet title="Chi tiết đối soát" close={close}>
    <Title>{row.order.externalOrderSn || row.order.id}</Title>
    <Caption>{row.order.attributedCollaborator?.fullName} · {row.order.store.name}</Caption>
    <EscrowProducts row={row} />
    <DetailLine label="Tiêu chuẩn chờ đối soát" value={money(amounts.standard)} />
    {amounts.deal !== undefined && amounts.deal !== null && <DetailLine label="Deal đang giữ" value={money(amounts.deal)} />}
    {row.availableAt && <DetailLine label="Mốc đủ 14 ngày" value={date(row.availableAt)} />}
    {row.order.holdReasons?.map(reason => <Badge key={reason}>{reason}</Badge>)}
    <QueryState loading={result.isLoading} error={result.error} retry={() => void result.refetch()} />
    {report?.dealHold && <Card style={{ marginHorizontal: 0 }}><Title>Ngăn Deal</Title>
      <DetailLine label={report.dealHold.isHeld ? "Đang giữ" : "Đã xử lý"} value={money(report.dealHold.amount)} />
      {report.dealMovements?.map(item => <View key={item.id} style={{ gap: 5, paddingVertical: 8 }}>
        <DetailLine label={item.kind === "HELD" ? "Ghi nhận Deal" : item.kind === "RELEASED" ? "Giải tỏa Deal" : "Thu hồi Deal"} value={`${Number(item.amount) > 0 ? "+" : ""}${money(item.amount)}`} />
        <Caption>{date(item.createdAt)}</Caption><Caption>Số dư ngăn Deal: {money(item.balanceBefore)} → {money(item.balanceAfter)}</Caption>
      </View>)}
      {!report.dealMovements?.length && page === 1 && <Caption>Khoản cũ chưa lưu số dư trước–sau của ngăn Deal.</Caption>}
    </Card>}
    <Title>Biến động ví</Title>
    {report?.items.map(item => <View key={item.id} style={{ gap: 6, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 10 }}>
      <DetailLine label={item.transactionType === "REVERSAL" ? "Thu hồi thù lao" : "Ghi nhận thù lao"} value={`${Number(item.amount) > 0 ? "+" : ""}${money(item.amount)}`} />
      <Caption>{date(item.createdAt)} · {item.balanceBucket === "PENDING" ? "Chờ đối soát" : item.balanceBucket === "AVAILABLE" ? "Khả dụng" : item.balanceBucket || "Ngăn ví"}</Caption>
      <Caption>Số dư: {money(item.balanceBefore)} → {money(item.balanceAfter)}</Caption>
    </View>)}
    {report && <PageControls page={page} totalPages={Math.max(page + (report.hasMoreDealMovements ? 1 : 0), Math.ceil(report.total / report.limit))} loading={result.isFetching} onChange={setPage} />}
    <Button title="Đóng" secondary onPress={close} />
  </BottomSheet>;
}
