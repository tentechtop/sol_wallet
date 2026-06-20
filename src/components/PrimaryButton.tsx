import React from "react";
import { ProButton } from "./ProfessionalUI";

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
  return (
    <ProButton
      disabled={disabled}
      loading={loading}
      onPress={onPress}
      title={title}
      tone={tone === "neutral" ? "primary" : tone}
    />
  );
}
