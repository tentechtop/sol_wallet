import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { appTheme } from "../theme/appTheme";

type PrimaryButtonProps = {
  readonly title: string;
  readonly tone?: "primary" | "neutral" | "outline" | "danger";
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly onPress: () => void;
};

export function PrimaryButton({
  title,
  tone = "primary",
  disabled = false,
  loading = false,
  onPress
}: PrimaryButtonProps): React.JSX.Element {
  const spinnerColor = tone === "outline" || tone === "danger"
    ? appTheme.colors.textPrimary
    : appTheme.colors.textOnDark;

  return (
    <Pressable
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        toneStyleMap[tone],
        pressed && !(disabled || loading) && styles.pressed,
        (disabled || loading) && styles.disabled
      ]}
    >
      {loading ? (
        <ActivityIndicator color={spinnerColor} />
      ) : (
        <Text style={[styles.text, toneTextStyleMap[tone]]}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    borderRadius: appTheme.radius.control,
    justifyContent: "center",
    minHeight: 56,
    paddingHorizontal: 18
  },
  disabled: {
    opacity: 0.48
  },
  pressed: {
    opacity: 0.82
  },
  text: {
    fontSize: 17,
    fontWeight: "700"
  },
  primary: {
    backgroundColor: appTheme.colors.surfaceStrong
  },
  neutral: {
    backgroundColor: appTheme.colors.surfaceStrong
  },
  outline: {
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderWidth: 1
  },
  danger: {
    backgroundColor: appTheme.colors.redSoft,
    borderColor: "#f3d7d2",
    borderWidth: 1
  },
  lightText: {
    color: appTheme.colors.textOnDark
  },
  darkText: {
    color: appTheme.colors.textPrimary
  },
  dangerText: {
    color: appTheme.colors.redText
  }
});

const toneStyleMap = {
  primary: styles.primary,
  neutral: styles.neutral,
  outline: styles.outline,
  danger: styles.danger
} as const;

const toneTextStyleMap = {
  primary: styles.lightText,
  neutral: styles.lightText,
  outline: styles.darkText,
  danger: styles.dangerText
} as const;
