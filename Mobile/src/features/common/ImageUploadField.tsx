import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { EvidenceViewer } from "../../components/EvidenceViewer";
import { ProductPhoto } from "../../components/ProductPhoto";
import { Button, Caption } from "../../components/ui";
import { colors } from "../../theme/tokens";
import { MediaPicker } from "./MediaPicker";
import { Evidence } from "./shared";

export function ImageUploadField({
  label, url, required, cover, disabled, onBusyChange, onUploaded, onRemove,
}: {
  label: string;
  url?: string | null;
  required?: boolean;
  cover?: boolean;
  disabled?: boolean;
  onBusyChange?(busy: boolean): void;
  onUploaded(url: string): void | Promise<unknown>;
  onRemove?(): void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}{required ? " *" : ""}</Text>
      {url && /\.(pdf|docx?|xlsx?|pptx?)([?#]|$)/i.test(url) ? (
        <Evidence urls={[url]} compact />
      ) : url ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Xem ${label.toLowerCase()}`}
          disabled={disabled}
          onPress={() => setPreview(url)}
        >
          <ProductPhoto uri={url} style={styles.photo} resizeMode="contain" />
          <Caption>Chạm ảnh để xem lớn</Caption>
        </Pressable>
      ) : null}
      <MediaPicker
        label={url ? "Đổi ảnh" : "Chọn ảnh"}
        cover={cover}
        disabled={disabled}
        hideHint={Boolean(url)}
        onBusyChange={onBusyChange}
        onUploaded={onUploaded}
      />
      {url && onRemove && <Button title="Bỏ ảnh" secondary disabled={disabled} onPress={onRemove} />}
      {preview && <EvidenceViewer url={preview} close={() => setPreview(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  label: { fontWeight: "600", color: colors.ink },
  photo: { height: 130, width: "100%", borderRadius: 8 },
});
