import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button, Caption, Field } from "../../components/ui";
import { colors } from "../../theme/tokens";

const zoneOffset = 7 * 60 * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, "0");
const vietnamWallTime = (offset = 0) => new Date(Date.now() + zoneOffset + offset).toISOString();
export const defaultCouponExpiry = () => vietnamWallTime(14 * 86400000).slice(0, 16);
export const couponExpiryTimestamp = (value: string) => Date.parse(`${value}+07:00`);

export function VietnamExpiryField({ value, onChange, disabled, label = "Hạn dùng" }: {
  value: string; onChange(value: string): void; disabled?: boolean; label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(value.slice(0, 7));
  const [day, setDay] = useState(value.slice(0, 10));
  const [hour, setHour] = useState(value.slice(11, 13));
  const [minute, setMinute] = useState(value.slice(14, 16));
  const [year, monthNumber] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, monthNumber - 1, 1));
  const blanks = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const today = vietnamWallTime().slice(0, 10);
  const go = (delta: number) => setMonth(new Date(Date.UTC(year, monthNumber - 1 + delta, 1)).toISOString().slice(0, 7));
  const draft = `${day}T${pad(Number(hour))}:${pad(Number(minute))}`;
  const valid = hour.length > 0 && minute.length > 0 && Number(hour) < 24 && Number(minute) < 60 && couponExpiryTimestamp(draft) > Date.now();
  return <View style={{ gap: 8 }}>
    <Caption>{label} · Giờ Việt Nam (UTC+7)</Caption>
    <Button title={`${value.slice(0, 10).split("-").reverse().join("/")} · ${value.slice(11)}`} secondary disabled={disabled} onPress={() => {
      setMonth(value.slice(0, 7)); setDay(value.slice(0, 10)); setHour(value.slice(11, 13)); setMinute(value.slice(14, 16)); setOpen(!open);
    }} />
    {open && <View style={{ gap: 10, padding: 10, borderWidth: 1, borderRadius: 12, borderColor: colors.brandBorder, backgroundColor: colors.white }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Button title="‹" soft onPress={() => go(-1)} />
        <Text style={{ color: colors.ink, fontWeight: "700" }}>Tháng {monthNumber}/{year}</Text>
        <Button title="›" soft onPress={() => go(1)} />
      </View>
      <View style={{ flexDirection: "row" }}>{["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map(label =>
        <Text key={label} style={{ width: "14.28%", textAlign: "center", fontSize: 11, color: colors.muted }}>{label}</Text>)}</View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {Array.from({ length: blanks + count }, (_, index) => {
          const number = index - blanks + 1;
          const date = `${month}-${pad(number)}`;
          return number < 1 ? <View key={index} style={{ width: "14.28%" }} /> : <Pressable key={index}
            accessibilityRole="button" accessibilityLabel={date} accessibilityState={{ selected: day === date, disabled: date < today }}
            disabled={date < today} onPress={() => setDay(date)}
            style={{ width: "14.28%", minHeight: 36, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: day === date ? colors.soft : colors.white }}>
            <Text style={{ color: date < today ? colors.muted : colors.ink, opacity: date < today ? 0.45 : 1 }}>{number}</Text>
          </Pressable>;
        })}
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><Field label="Giờ · 24h" value={hour} keyboardType="number-pad" maxLength={2} onChangeText={text => setHour(text.replace(/\D/g, ""))} /></View>
        <View style={{ flex: 1 }}><Field label="Phút" value={minute} keyboardType="number-pad" maxLength={2} onChangeText={text => setMinute(text.replace(/\D/g, ""))} /></View>
      </View>
      <Button title="Xong" disabled={!valid || disabled} onPress={() => { onChange(draft); setOpen(false); }} />
    </View>}
  </View>;
}
