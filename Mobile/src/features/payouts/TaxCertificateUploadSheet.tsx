import { useEffect, useState } from "react";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { BottomSheet } from "../../components/BottomSheet";
import { Button, Caption, ErrorNotice, Field } from "../../components/ui";
import { useSuccessToast } from "../../components/SuccessToast";
import { useOperation } from "../../hooks/useOperation";
import { api } from "../../services/api";
import { money } from "../../types/contracts";
import {
  isPdfHeader,
  MAX_CERTIFICATE_BYTES,
  PDF_MIME,
  vietnamIssuedAt,
} from "./tax-document-policy";

const removeCopy = (uri: string) => {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    /* Cache cleanup can be retried by the operating system. */
  }
};

export function TaxCertificateUploadSheet({
  payout,
  close,
  refresh,
}: {
  payout: { id: string; fullName: string; taxAmount: number | string };
  close(): void;
  refresh(): Promise<unknown>;
}) {
  const [issuer, setIssuer] = useState("");
  const [number, setNumber] = useState("");
  const [date, setDate] = useState("");
  const [attachment, setAttachment] =
    useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const picker = useOperation();
  const upload = useOperation();
  const success = useSuccessToast();
  const busy = picker.busy || upload.busy;
  const issuedAt = vietnamIssuedAt(date);
  useEffect(
    () => () => {
      if (attachment) removeCopy(attachment.uri);
    },
    [attachment],
  );
  const pick = () =>
    void picker.run(async () => {
      const selection = await DocumentPicker.getDocumentAsync({
        type: PDF_MIME,
        copyToCacheDirectory: true,
      });
      if (selection.canceled) return;
      const asset = selection.assets[0];
      const file = new File(asset.uri);
      try {
        const size = asset.size ?? file.size;
        if (!size || size > MAX_CERTIFICATE_BYTES)
          throw new Error("Chọn tệp PDF tối đa 5 MB.");
        const handle = file.open();
        try {
          if (!isPdfHeader(await handle.readBytes(5)))
            throw new Error("Tệp được chọn không phải PDF hợp lệ.");
        } finally {
          handle.close();
        }
        setAttachment(asset);
      } catch (error) {
        removeCopy(asset.uri);
        throw error;
      }
    });
  const submit = () => {
    if (!attachment || !issuedAt || !issuer.trim() || !number.trim()) return;
    void upload.run(async () => {
      const form = new FormData();
      form.append("file", new File(attachment.uri), attachment.name);
      form.append("issuer", issuer.trim());
      form.append("certificateNumber", number.trim());
      form.append("issuedAt", issuedAt);
      try {
        await api.request(
          `/admin/payouts/${encodeURIComponent(payout.id)}/tax-certificate`,
          {
            method: "POST",
            body: form,
            timeout: 60000,
          },
        );
      } finally {
        void refresh();
      }
      success("Đã đính kèm chứng từ phí vận hành");
      close();
    });
  };
  return (
    <BottomSheet
      title="Đính kèm chứng từ phí vận hành"
      close={() => {
        if (!busy) close();
      }}
    >
      <Caption>
        {payout.fullName} · Phí vận hành đã khấu trừ {money(payout.taxAmount)}
      </Caption>
      <Field
        label="Đơn vị phát hành"
        value={issuer}
        onChangeText={setIssuer}
        maxLength={150}
        editable={!busy}
      />
      <Field
        label="Số chứng từ"
        value={number}
        onChangeText={setNumber}
        maxLength={100}
        editable={!busy}
      />
      <Field
        label="Ngày phát hành"
        placeholder="DD/MM/YYYY"
        value={date}
        onChangeText={(value) => {
          const digits = value.replace(/\D/g, "").slice(0, 8);
          setDate(
            [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)]
              .filter(Boolean)
              .join("/"),
          );
        }}
        keyboardType="number-pad"
        maxLength={10}
        editable={!busy}
      />
      {date.length === 10 && !issuedAt && (
        <Caption>Ngày phát hành không hợp lệ.</Caption>
      )}
      <Button
        title={attachment ? "Đổi tệp PDF" : "Chọn PDF · tối đa 5 MB"}
        secondary
        disabled={upload.busy}
        loading={picker.busy}
        onPress={pick}
      />
      {attachment && <Caption>{attachment.name}</Caption>}
      <ErrorNotice error={upload.error || picker.error} />
      <Button
        title="Lưu chứng từ"
        soft
        loading={upload.busy}
        disabled={
          picker.busy ||
          !attachment ||
          !issuedAt ||
          !issuer.trim() ||
          !number.trim()
        }
        onPress={submit}
      />
    </BottomSheet>
  );
}
