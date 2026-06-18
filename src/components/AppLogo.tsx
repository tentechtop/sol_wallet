import React from "react";
import { Image, StyleSheet, View } from "react-native";

const walletLogoSource = require("../../assets/solana-wallet-icon.png");

type AppLogoProps = {
  readonly size?: number;
  readonly framed?: boolean;
};

export function AppLogo({ size = 56, framed = false }: AppLogoProps): React.JSX.Element {
  return (
    <View style={[styles.container, framed && styles.framed, { height: size, width: size }]}>
      <Image source={walletLogoSource} style={{ borderRadius: size * 0.24, height: size, width: size }} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: "hidden"
  },
  framed: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 6
  }
});
