import { Alert } from "react-native";
import * as Clipboard from "expo-clipboard";

export async function copyText(text: string, successMessage: string): Promise<void> {
  const trimmedText = text.trim();
  if (!trimmedText) {
    throw new Error("复制内容不能为空");
  }
  await Clipboard.setStringAsync(trimmedText);
  Alert.alert("已复制", successMessage);
}
