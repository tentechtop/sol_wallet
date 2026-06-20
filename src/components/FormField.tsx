import React from "react";
import type { KeyboardTypeOptions } from "react-native";
import { ProField } from "./ProfessionalUI";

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
    <ProField
      editable={props.editable}
      keyboardType={props.keyboardType}
      label={props.label}
      onChangeText={props.onChangeText}
      placeholder={props.placeholder}
      secureTextEntry={props.secureTextEntry}
      value={props.value}
    />
  );
}
