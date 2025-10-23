// components/PillButton.tsx
import React from "react";
import { Text, TouchableOpacity, ViewStyle, TextStyle } from "react-native";

type Props = {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "success" | "ghost";
  style?: ViewStyle;
  textStyle?: TextStyle;
  disabled?: boolean;
};

export default function PillButton({
  label,
  onPress,
  variant = "ghost",
  style,
  textStyle,
  disabled,
}: Props) {
  const bg =
    variant === "primary"
      ? "#e5f0ff"
      : variant === "success"
      ? "#eaf7ee"
      : "#f3f4f6";
  const color =
    variant === "primary"
      ? "#2563eb"
      : variant === "success"
      ? "#16a34a"
      : "#111827";

  return (
    <TouchableOpacity
      disabled={disabled}
      onPress={onPress}
      style={[
        {
          backgroundColor: bg,
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderRadius: 999,
          minHeight: 36,
          justifyContent: "center",
        },
        style,
      ]}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    >
      <Text
        numberOfLines={1}
        style={[{ color, fontWeight: "700", fontSize: 14 }, textStyle]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}
