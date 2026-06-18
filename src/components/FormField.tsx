import React from "react";
import { StyleSheet, Text, TextInput, View, type KeyboardTypeOptions } from "react-native";
import { appTheme } from "../theme/appTheme";

type FormFieldProps = {
  readonly label: string;
  readonly value: string;
  readonly placeholder: string;
  readonly editable?: boolean;
  readonly secureTextEntry?: boolean;
  readonly keyboardType?: KeyboardTypeOptions;
  readonly onChangeText: (value: string) => void;
};

export function FormField(props: FormFieldProps): React.JSX.Element {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{props.label}</Text>
      <TextInput
        autoCapitalize="none"
        autoCorrect={false}
        editable={props.editable ?? true}
        keyboardType={props.keyboardType}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor={appTheme.colors.textMuted}
        secureTextEntry={props.secureTextEntry}
        style={[styles.input, props.editable === false && styles.inputDisabled]}
        value={props.value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 8
  },
  label: {
    color: appTheme.colors.textPrimary,
    fontSize: 13,
    fontWeight: "700"
  },
  input: {
    backgroundColor: appTheme.colors.surfaceRaised,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.control,
    borderWidth: 1,
    color: appTheme.colors.textPrimary,
    fontSize: 16,
    minHeight: 54,
    paddingHorizontal: 16
  },
  inputDisabled: {
    backgroundColor: appTheme.colors.surfaceMuted,
    color: appTheme.colors.textSecondary
  }
});
