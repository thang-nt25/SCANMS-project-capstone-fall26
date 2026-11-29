import { useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
import * as Linking from "expo-linking";
import { z } from "zod";
import { BankSelect } from "../../components/BankSelect";
import { Badge, Button, Caption, Card, Empty, ErrorNotice, Field, PageControls, Title } from "../../components/ui";
import { money, statusText } from "../../types/contracts";
import { amount, confirmAction, QueryState, useCommand, useResource } from "../common/shared";
import { useOperation } from "../../hooks/useOperation";
import { api } from "../../services/api";

const history = z.object({
  total: z.number(), items: z.array(z.object({
    id: z.string(), amount, status: z.string(), createdAt: z.string(), bankName: z.string(),
    bankAccountNumber: z.string(), bankRefCode: z.string().nullish(), note: z.string().nullish(),
    hasProof: z.boolean().optional(),
  })),
});

export function CustomerWithdrawalsPanel({ balance, active }: { balance: number; active: boolean }) {
  const [formOpen, setFormOpen] = useState(false);
  const [draftAmount, setDraftAmount] = useState("");
  const [bank, setBank] = useState("");
  const [account, setAccount] = useState("");
  const [holder, setHolder] = useState("");
  const [page, setPage] = useState(1);
  const attempt = useRef<{ fingerprint: string; requestKey: string } | null>(null);
  const command = useCommand();
  const proof = useOperation();
  const result = useResource("customer-withdrawals", `/customer/withdrawals?page=${page}&limit=10`, history, active);
  const value = Number(draftAmount);
  const valid = Number.isSafeInteger(value) && value >= 200000 && value <= balance && value <= 999999999999 &&
    bank.length >= 2 && bank.length <= 100 && /^[0-9]{6,30}$/.test(account) && holder.trim().length >= 2;
  const submit = () => {
    if (!valid || command.busy) return;
    const body = { amount: value, bankName: bank, bankAccountNumber: account, bankAccountName: holder.trim().toUpperCase() };
    confirmAction("Xác nhận rút tiền", `${money(value)} · ${bank} · ${account}\n${body.bankAccountName}`, () => {
      const fingerprint = JSON.stringify(body);
      if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, requestKey: randomUUID() };
      void command.execute("/customer/withdrawals", "POST", { ...body, requestKey: attempt.current.requestKey }, () => {
        setFormOpen(false);
        setDraftAmount("");
        setPage(1);
        attempt.current = null;
      });
    });
  };
  return <Card>
    <Title>Rút tiền từ ví mua sắm</Title>
    <Caption>Rút tối thiểu {money(200000)} · Khả dụng {money(balance)}</Caption>
    <Button title={formOpen ? "Thu gọn" : "Tạo yêu cầu rút tiền"} secondary disabled={command.busy} onPress={() => setFormOpen(open => !open)} />
    {formOpen && <>
      <Field label="Số tiền rút" value={draftAmount} onChangeText={text => setDraftAmount(text.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={12} editable={!command.busy} />
      <BankSelect value={bank} onChange={setBank} disabled={command.busy} />
      <Field label="Số tài khoản" value={account} onChangeText={text => setAccount(text.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={30} editable={!command.busy} />
      <Field label="Tên chủ tài khoản" value={holder} onChangeText={setHolder} maxLength={150} editable={!command.busy} />
      <ErrorNotice error={command.error} />
      <Button title="Gửi yêu cầu rút tiền" disabled={!valid} loading={command.busy} onPress={submit} />
    </>}
    <Title>Lịch sử rút tiền</Title>
    <ErrorNotice error={proof.error} />
    <QueryState loading={result.isLoading} error={result.error} retry={() => void result.refetch()} />
    {result.data?.items.length === 0 && <Empty text="Chưa có yêu cầu rút tiền." />}
    {result.data?.items.map(item => <Card key={item.id}>
      <Title>{money(item.amount)}</Title>
      <Badge>{statusText(item.status)}</Badge>
      <Caption>{item.bankName} · {item.bankAccountNumber}</Caption>
      <Caption>{new Date(item.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</Caption>
      {item.bankRefCode && <Caption>Mã chuyển khoản: {item.bankRefCode}</Caption>}
      {item.note && <Caption>{item.note}</Caption>}
      {item.hasProof && <Button title="Xem chứng từ" secondary disabled={proof.busy} onPress={() => void proof.run(async () => {
        const result = z.object({ url: z.url({ protocol: /^https$/ }) }).parse(
          await api.request(`/customer/withdrawals/${encodeURIComponent(item.id)}/proof`),
        );
        await Linking.openURL(result.url);
      })} />}
    </Card>)}
    <PageControls page={page} totalPages={Math.max(1, Math.ceil((result.data?.total ?? 0) / 10))} loading={result.isFetching} onChange={setPage} />
  </Card>;
}
