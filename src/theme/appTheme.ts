export const appTheme = {
  colors: {
    appBackground: "#f7f7f5",
    surface: "#ffffff",
    surfaceMuted: "#f1f2f4",
    surfaceRaised: "#fafafa",
    surfaceStrong: "#090a0c",
    surfaceStrongSoft: "#101215",
    border: "#e7e8eb",
    borderStrong: "#32353a",
    textPrimary: "#08090b",
    textSecondary: "#676a73",
    textMuted: "#a0a4ae",
    textOnDark: "#ffffff",
    textOnDarkMuted: "#b8bbc2",
    green: "#18b75a",
    greenSoft: "#e8f8ee",
    greenText: "#17a852",
    neonGreen: "#22f0c4",
    neonPurple: "#8c5cff",
    redSoft: "#fff0ed",
    redText: "#d15745",
    blueSoft: "#edf3ff",
    blueText: "#2e6ce8",
    purpleSoft: "#f1e9ff",
    purpleText: "#7a46ff",
    shadow: "#000000",
    iconMuted: "#686b73"
  },
  radius: {
    page: 28,
    section: 22,
    card: 18,
    control: 16,
    tile: 16,
    pill: 999
  },
  spacing: {
    page: 18,
    section: 18,
    item: 14,
    compact: 10,
    micro: 6
  }
} as const;

export const surfaceShadow = {
  elevation: 5,
  shadowColor: appTheme.colors.shadow,
  shadowOffset: { width: 0, height: 12 },
  shadowOpacity: 0.08,
  shadowRadius: 22
} as const;

export const darkSurfaceShadow = {
  elevation: 8,
  shadowColor: appTheme.colors.shadow,
  shadowOffset: { width: 0, height: 16 },
  shadowOpacity: 0.22,
  shadowRadius: 28
} as const;
