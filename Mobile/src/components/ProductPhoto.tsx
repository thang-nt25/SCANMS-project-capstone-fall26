import { useRef, useState } from "react";
import {
  Image,
  StyleSheet,
  Text,
  View,
  type ImageProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Icon } from "./commerce";
import { colors } from "../theme/tokens";
import { imageSource } from "../services/image-source";

/** Unavailable merchant media falls back to a neutral placeholder, never another product. */
export function ProductPhoto({
  uri,
  style,
  resizeMode = "cover",
  previewGroup,
}: {
  uri?: string | null;
  style?: StyleProp<ViewStyle>;
  resizeMode?: ImageProps["resizeMode"];
  previewGroup?: string;
}) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ uri: string; group: string }>();
  const current = useRef(uri);
  current.current = uri;
  const source = imageSource(uri);
  const previous = previewGroup && loaded?.group === previewGroup && loaded.uri !== uri && failedUri !== uri ? imageSource(loaded.uri) : undefined;
  return (
    <View style={[styles.container, style]}>
      <Icon name="image" size={26} color={colors.brandBorder} />
      <Text style={styles.label}>SCANMS</Text>
      {previous && <Image source={previous} resizeMode={resizeMode} style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} />}
      {source && failedUri !== uri && (
        <Image
          key={uri}
          source={source}
          resizeMode={resizeMode}
          style={[StyleSheet.absoluteFill, { width: "100%", height: "100%", opacity: previous ? 0 : 1 }]}
          onLoad={() => { if (uri && current.current === uri) setLoaded({ uri, group: previewGroup || "" }); }}
          onError={() => setFailedUri(uri || null)}
        />
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.sand,
    overflow: "hidden",
  },
  label: { color: colors.muted, fontSize: 8, letterSpacing: 1.2 },
});
