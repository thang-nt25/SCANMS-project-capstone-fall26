import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button, Caption, ErrorNotice, Field, Screen, Title } from "../../components/ui";
import { BottomSheet } from "../../components/BottomSheet";
import { Choice, useResource, QueryState } from "../common/shared";
import { z } from "zod";
import { ImageUploadField } from "../common/ImageUploadField";
import { SelectField } from "../common/SelectField";
import { api } from "../../services/api";
import { useOperation } from "../../hooks/useOperation";
import {
  applicationDraft,
  applicationSchema, PolicySchema,
  parseContentStyles,
  platforms,
  type KolApplication,
} from "./kyc-contracts";
import { createKycService } from "./kyc-service";
import { colors } from "../../theme/tokens";
import { BankSelect } from "../../components/BankSelect";

export function KolApplicationForm({
  application,
  close,
  saved,
  inline = false,
}: {
  application?: KolApplication | null;
  close(): void;
  saved(): Promise<unknown>;
  inline?: boolean;
}) {
  const [birthDate,setBirthDate]=useState(application?.socialLinksJson?.birthDate??"");
  const policy=useResource("kol-review-policy","/kyc/policy",PolicySchema);
  const rules=policy.data;
  const [draft, setDraft] = useState(() => applicationDraft(application)),
    [contentStylesInput, setContentStylesInput] = useState(() => applicationDraft(application).contentStyles.join(", ")),
    [followerInputs, setFollowerInputs] = useState(() => applicationDraft(application).channels.map(channel => String(channel.followerCount))),
    [position, setPosition] = useState(0),
    [formError, setFormError] = useState(""),
    [agreed, setAgreed] = useState(false),
    [uploading, setUploading] = useState(false);
  const operation = useOperation(),
    service = createKycService(api);
  const busy = operation.busy || uploading;
  const steps = inline ? [1, 0, 2] : [0, 1, 2];
  const step = steps[position];
  const stepLabels = ["Định danh", inline ? "Hồ sơ sáng tạo" : "Kênh xã hội", "Ngân hàng"];
  const categories = useResource(
    "kol-specialties",
    "/public/products/categories",
    z.array(z.object({ name: z.string() })),
  );
  const field = (
    key: Exclude<
      keyof typeof draft,
      "channels" | "specialtyCategories" | "contentStyles"
    >,
    label: string,
  ) => (
    <Field
      key={key}
      label={label}
      value={draft[key]}
      editable={!busy}
      keyboardType={key === "idCardNumber" || key === "bankAccountNumber" ? "numeric" : "default"}
      maxLength={key === "idCardNumber" ? 12 : key === "taxCode" ? 30 : key === "bio" ? 1000 : key === "bankAccountNumber" ? 50 : undefined}
      onChangeText={(value) => setDraft((old) => ({ ...old, [key]: value }))}
      multiline={key === "bio"}
    />
  );
  const content = (
    <>
      <Caption>
        Hồ sơ được kích hoạt sau khi vận hành thẩm định. KOL mới bắt đầu ở bậc
        Đồng.
      </Caption>
      {rules?.age ? <Caption>Từ {rules.age} tuổi · {rules.channels} kênh trở lên · Tối thiểu {rules.followers} lượt theo dõi{rules.bank?" · Cần tài khoản ngân hàng":""}{rules.phone?" · Cần số điện thoại":""}</Caption>:null}
      <Choice
        label="Hồ sơ gồm 3 bước"
        value={String(position)}
        disabled={busy}
        options={steps.map((key, i) => ({
          value: String(i),
          label: `${i + 1}. ${stepLabels[key]}`,
        }))}
        onChange={(value) => { setFormError(""); setPosition(Number(value)); }}
      />
      {step === 0 && (
        <>
          {rules?.age ? <Field label="Ngày sinh theo CCCD (YYYY-MM-DD)" value={birthDate} onChangeText={setBirthDate}/>:null}
          {field("idCardNumber", "CCCD · 12 chữ số *")}
          {field("taxCode", "Mã số thuế cá nhân *")}
          {!inline && field("bio", "Giới thiệu năng lực")}
          <ImageUploadField
            required
            label="Ảnh CCCD mặt trước"
            url={draft.frontCardUrl}
            disabled={busy}
            onBusyChange={setUploading}
            onUploaded={(frontCardUrl) =>
              setDraft((old) => ({ ...old, frontCardUrl }))
            }
          />
          <ImageUploadField
            required
            label="Ảnh CCCD mặt sau"
            url={draft.backCardUrl}
            disabled={busy}
            onBusyChange={setUploading}
            onUploaded={(backCardUrl) =>
              setDraft((old) => ({ ...old, backCardUrl }))
            }
          />
        </>
      )}
      {step === 1 && (
        <>
          {inline && field("bio", "Giới thiệu bản thân")}
          <Caption>Ngành hàng sở trường giúp Shop tìm đúng đối tác.</Caption>
          <QueryState
            loading={categories.isLoading}
            error={categories.error}
            retry={() => void categories.refetch()}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {(categories.data || []).map((category) => (
              <Pressable
                key={category.name}
                accessibilityRole="checkbox"
                accessibilityState={{
                  checked: draft.specialtyCategories.includes(category.name),
                  disabled: busy,
                }}
                disabled={busy}
                style={{
                  flexBasis: "48%",
                  flexGrow: 1,
                  minHeight: 42,
                  padding: 10,
                  borderWidth: 1,
                  borderRadius: 10,
                  justifyContent: "center",
                  borderColor: draft.specialtyCategories.includes(category.name)
                    ? colors.brand
                    : colors.line,
                  backgroundColor: draft.specialtyCategories.includes(
                    category.name,
                  )
                    ? colors.soft
                    : colors.white,
                }}
                onPress={() =>
                  setDraft((old) => ({
                    ...old,
                    specialtyCategories: old.specialtyCategories.includes(
                      category.name,
                    )
                      ? old.specialtyCategories.filter(
                          (name) => name !== category.name,
                        )
                      : [...old.specialtyCategories, category.name],
                  }))
                }
              >
                <Text
                  style={{ color: colors.ink, fontSize: 12, lineHeight: 18 }}
                >
                  {draft.specialtyCategories.includes(category.name)
                    ? "✓ "
                    : ""}
                  {category.name}
                </Text>
              </Pressable>
            ))}
          </View>
          <Field
            label="Phong cách nội dung (cách nhau bằng dấu phẩy)"
            value={contentStylesInput}
            editable={!busy}
            onChangeText={setContentStylesInput}
          />
          {draft.channels.map((channel, i) => (
            <View
              key={i}
              style={{
                padding: 12,
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 14,
                gap: 12,
              }}
            >
              <Text style={{ color: colors.ink, fontWeight: "700" }}>
                Kênh {i + 1}
                {i === 0 ? " · Kênh chính" : ""}
              </Text>
              <SelectField
                compact
                label="Nền tảng"
                value={channel.platform}
                disabled={busy}
                options={platforms.filter(p=>!rules||rules.platforms.includes(p)).map((value) => ({ value, label: value }))}
                onChange={(platform) =>
                  setDraft((old) => ({
                    ...old,
                    channels: old.channels.map((ch, index) =>
                      index === i
                        ? {
                            ...ch,
                            platform: platform as typeof channel.platform,
                          }
                        : ch,
                    ),
                  }))
                }
              />
              {(
                [
                  ["channelName", "Tên kênh *"],
                  ["channelUrl", "URL kênh chính chủ (HTTPS) *"],
                  ["followerCount", "Số người theo dõi *"],
                ] as const
              ).map(([key, label]) => (
                <Field
                  key={key}
                  label={label}
                  value={key === "followerCount" ? followerInputs[i] ?? "" : channel[key]}
                  editable={!busy}
                  autoCapitalize="none"
                  keyboardType={key === "followerCount" ? "numeric" : "default"}
                  onChangeText={(value) => {
                    if (key === "followerCount") {
                      setFollowerInputs(old => old.map((count, index) => index === i ? value : count));
                      return;
                    }
                    setDraft((old) => ({
                      ...old,
                      channels: old.channels.map((ch, index) =>
                        index === i
                          ? {
                              ...ch,
                              [key]: value,
                            }
                          : ch,
                      ),
                    }));
                  }}
                />
              ))}
              <ImageUploadField
                required={!rules?.age||rules.proof&&channel.isPrimary}
                label="Ảnh quản trị chứng minh sở hữu kênh"
                url={channel.channelProofUrl}
                disabled={busy}
                onBusyChange={setUploading}
                onUploaded={(channelProofUrl) =>
                  setDraft((old) => ({
                    ...old,
                    channels: old.channels.map((ch, index) =>
                      index === i ? { ...ch, channelProofUrl } : ch,
                    ),
                  }))
                }
              />
              {i > 0 && (
                <Button
                  title="Bỏ kênh này"
                  secondary
                  disabled={operation.busy}
                  onPress={() => {
                    setFollowerInputs(old => old.filter((_, index) => index !== i));
                    setDraft((old) => ({
                      ...old,
                      channels: old.channels.filter((_, index) => index !== i),
                    }));
                  }}
                />
              )}
            </View>
          ))}
          <Button
            title="Thêm kênh xã hội"
            secondary
            disabled={operation.busy || draft.channels.length >= 5}
            onPress={() => {
              setFollowerInputs(old => [...old, ""]);
              setDraft((old) => ({
                ...old,
                channels: [
                  ...old.channels,
                  {
                    platform: "TIKTOK",
                    channelName: "",
                    channelUrl: "",
                    followerCount: 0,
                    channelProofUrl: "",
                    isPrimary: false,
                  },
                ],
              }));
            }}
          />
        </>
      )}
      {step === 2 && (
        <>
          <Caption>Điền tài khoản ngân hàng chính chủ để nhận thù lao.</Caption>
          <BankSelect value={draft.bankName} onChange={bankName => setDraft(old => ({ ...old, bankName }))} disabled={busy} />
          {field("bankAccountNumber", rules?.age&&!rules.bank?"Số tài khoản":"Số tài khoản *")}
          {field("bankAccountName", rules?.age&&!rules.bank?"Tên chủ tài khoản":"Tên chủ tài khoản *")}
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: agreed, disabled: operation.busy }}
            disabled={operation.busy}
            onPress={() => setAgreed((value) => !value)}
            style={{ paddingVertical: 12 }}
          >
            <Text style={{ color: colors.ink, lineHeight: 22 }}>
              {agreed ? "☑" : "☐"} Tôi xác nhận thông tin và kênh là của tôi,
              đồng ý gửi hồ sơ để thẩm định.
            </Text>
          </Pressable>
        </>
      )}
      <ErrorNotice error={formError || operation.error} />
      {position < steps.length - 1 ? (
        <Button
          title="Tiếp tục"
          disabled={busy}
          onPress={() => { setFormError(""); setPosition((value) => value + 1); }}
        />
      ) : (
        <Button
          title="Gửi hồ sơ KOL"
          disabled={!agreed || uploading}
          loading={operation.busy}
          onPress={() => {
            const input = applicationSchema(rules).safeParse({
              ...(rules?.age?{birthDate}:{}),
              ...draft,
              bankAccountName: draft.bankAccountName.trim().toUpperCase(),
              contentStyles: parseContentStyles(contentStylesInput),
              channels: draft.channels.map((channel, index) => ({
                ...channel,
                followerCount: followerInputs[index] === "" ? NaN : Number(followerInputs[index]),
              })),
            });
            if (!input.success) {
              const issue = input.error.issues[0];
              setFormError(issue?.message || "Kiểm tra lại hồ sơ.");
              const targetStep = ["channels", "specialtyCategories", "contentStyles"].includes(String(issue?.path[0])) ? 1 : ["bankName", "bankAccountNumber", "bankAccountName"].includes(String(issue?.path[0])) ? 2 : 0;
              setPosition(steps.indexOf(targetStep));
              return;
            }
            setFormError("");
            void operation.run(async () => {
              await service.submit(input.data,rules);
              await saved();
              if (!inline) close();
            });
          }}
        />
      )}
      {position > 0 && (
        <Button
          title="Quay lại"
          secondary
          disabled={busy}
          onPress={() => { setFormError(""); setPosition((value) => value - 1); }}
        />
      )}
    </>
  );
  if (inline) {
    return (
      <Screen scroll>
        <Title>Hoàn tất hồ sơ Cộng tác viên / KOL</Title>
        <Button title="Để sau, vào trang Khách hàng" secondary disabled={busy} onPress={close} />
        {content}
      </Screen>
    );
  }
  return (
    <BottomSheet title="Đăng ký đối tác KOL/KOC" close={() => { if (!busy) close(); }}>
      {content}
    </BottomSheet>
  );
}
