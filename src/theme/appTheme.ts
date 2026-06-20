export const appTheme = {
  colors: {
    appBackground: "#f7f8fb",
    surface: "#ffffff",
    surfaceMuted: "#f3f5f9",
    surfaceRaised: "#f9fafc",
    surfaceStrong: "#06070a",
    surfaceStrongSoft: "#11141a",
    border: "#e5e8ef",
    borderStrong: "#252a35",
    textPrimary: "#08090b",
    textSecondary: "#626774",
    textMuted: "#9aa1ad",
    textOnDark: "#ffffff",
    textOnDarkMuted: "#b8bfcb",
    green: "#18b75a",
    greenSoft: "#e8f8ee",
    greenText: "#17a852",
    neonCyan: "#25d9ff",
    neonGreen: "#20e1c2",
    neonPurple: "#8a5cff",
    neonBlue: "#3277ff",
    redSoft: "#fff0ed",
    redText: "#d15745",
    blueSoft: "#edf3ff",
    blueText: "#2d6df6",
    purpleSoft: "#f1e9ff",
    purpleText: "#7a46ff",
    warningSoft: "#fff7e6",
    warningText: "#b56b00",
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
