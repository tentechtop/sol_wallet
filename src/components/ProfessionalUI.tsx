import React from "react";
import {
  ActivityIndicator,
  ImageBackground,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type ViewStyle
} from "react-native";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { AppLogo } from "./AppLogo";
import { appTheme, darkSurfaceShadow, surfaceShadow } from "../theme/appTheme";

const hologramImageSource = require("../../assets/sol-splash-poster.png");

type FeatherIconName = React.ComponentProps<typeof Feather>["name"];
type MaterialIconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

export type TopSegment = "assets" | "contracts";
export type BottomTabKey = "assets" | "privacy" | "contracts" | "dpos" | "account";

export type FilterChipItem = {
  readonly key: string;
  readonly label: string;
};

export type MetricItem = {
  readonly label: string;
  readonly value: string;
  readonly hint?: string;
  readonly tone?: "default" | "blue" | "purple" | "success" | "warning" | "danger";
};

export type InfoRowItem = {
  readonly label: string;
  readonly value: string;
  readonly mono?: boolean;
  readonly copyable?: boolean;
};

export type ActionItem = {
  readonly label: string;
  readonly icon: FeatherIconName;
  readonly onPress: () => void;
};

export function ProScreen(props: {
  readonly children: React.ReactNode;
  readonly contentStyle?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  return (
    <ScrollView
      contentContainerStyle={[styles.screenContent, props.contentStyle]}
      showsVerticalScrollIndicator={false}
    >
      {props.children}
    </ScrollView>
  );
}

export function ProTopBar(props: {
  readonly activeSegment?: TopSegment;
  readonly onOpenAssets?: () => void;
  readonly onOpenContracts?: () => void;
  readonly onOpenScan?: () => void;
  readonly onOpenAccount?: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.topBar}>
      <View style={styles.brandWrap}>
        <AppLogo size={34} />
        <Text style={styles.brandText}>SOL</Text>
      </View>
      <View style={styles.topSegment}>
        <SegmentButton
          active={(props.activeSegment ?? "assets") === "assets"}
          label="资产"
          onPress={props.onOpenAssets}
        />
        <SegmentButton
          active={props.activeSegment === "contracts"}
          label="合约"
          onPress={props.onOpenContracts}
        />
      </View>
      <View style={styles.topActions}>
        <IconPressable icon="maximize" onPress={props.onOpenScan} />
        <IconPressable icon="user" onPress={props.onOpenAccount} />
      </View>
    </View>
  );
}

export function PageHeader(props: {
  readonly title: string;
  readonly subtitle?: string;
  readonly onBack?: () => void;
  readonly right?: React.ReactNode;
}): React.JSX.Element {
  return (
    <View style={styles.pageHeader}>
      {props.onBack ? <IconPressable icon="chevron-left" onPress={props.onBack} /> : null}
      <View style={styles.pageHeaderText}>
        <Text style={styles.pageTitle}>{props.title}</Text>
        {props.subtitle ? <Text style={styles.pageSubtitle}>{props.subtitle}</Text> : null}
      </View>
      {props.right}
    </View>
  );
}

export function HologramCard(props: {
  readonly children: React.ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly compact?: boolean;
}): React.JSX.Element {
  return (
    <View style={[styles.hologramCard, props.compact && styles.hologramCardCompact, props.style]}>
      <ImageBackground
        imageStyle={styles.hologramImage}
        resizeMode="cover"
        source={hologramImageSource}
        style={styles.hologramImageWrap}
      >
        <View style={styles.hologramDarkOverlay} />
        <View style={styles.hologramBlueOverlay} />
        <View style={styles.hologramContent}>{props.children}</View>
      </ImageBackground>
    </View>
  );
}

export function InfoCard(props: {
  readonly children: React.ReactNode;
  readonly title?: string;
  readonly subtitle?: string;
  readonly right?: React.ReactNode;
  readonly style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  return (
    <View style={[styles.infoCard, props.style]}>
      {props.title ? (
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTextGroup}>
            <Text style={styles.sectionTitle}>{props.title}</Text>
            {props.subtitle ? <Text style={styles.sectionSubtitle}>{props.subtitle}</Text> : null}
          </View>
          {props.right}
        </View>
      ) : null}
      {props.children}
    </View>
  );
}

export function MetricGrid(props: {
  readonly items: readonly MetricItem[];
  readonly columns?: 2 | 3 | 4;
  readonly dark?: boolean;
}): React.JSX.Element {
  const columns = props.columns ?? 2;
  const compact = columns === 4;
  return (
    <View style={styles.metricGrid}>
      {props.items.map((item) => (
        <View
          key={`${item.label}-${item.value}`}
          style={[
            styles.metricCell,
            props.dark && styles.metricCellDark,
            columns === 3 && styles.metricCellThree,
            columns === 4 && styles.metricCellFour
          ]}
        >
          <Text style={[styles.metricLabel, compact && styles.metricLabelCompact, props.dark && styles.metricLabelDark]}>
            {item.label}
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[
              styles.metricValue,
              compact && styles.metricValueCompact,
              metricToneStyle(item.tone),
              props.dark && styles.metricValueDark
            ]}
          >
            {item.value}
          </Text>
          {item.hint ? (
            <Text numberOfLines={2} style={[styles.metricHint, compact && styles.metricHintCompact, props.dark && styles.metricHintDark]}>
              {item.hint}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export function InfoRows(props: {
  readonly rows: readonly InfoRowItem[];
  readonly dark?: boolean;
}): React.JSX.Element {
  return (
    <View style={styles.infoRows}>
      {props.rows.map((row) => (
        <View key={`${row.label}-${row.value}`} style={[styles.infoRow, props.dark && styles.infoRowDark]}>
          <Text style={[styles.infoLabel, props.dark && styles.infoLabelDark]}>{row.label}</Text>
          <View style={styles.infoValueWrap}>
            <Text
              selectable={row.copyable}
              numberOfLines={2}
              style={[styles.infoValue, props.dark && styles.infoValueDark, row.mono && styles.monoValue]}
            >
              {row.value}
            </Text>
            {row.copyable ? (
              <Feather color={props.dark ? appTheme.colors.textOnDarkMuted : appTheme.colors.iconMuted} name="copy" size={14} />
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

export function FilterChips(props: {
  readonly items: readonly FilterChipItem[];
  readonly activeKey: string;
  readonly onChange: (key: string) => void;
}): React.JSX.Element {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
      {props.items.map((item) => (
        <Pressable
          key={item.key}
          onPress={() => props.onChange(item.key)}
          style={({ pressed }) => [
            styles.filterChip,
            item.key === props.activeKey && styles.filterChipActive,
            pressed && styles.pressed
          ]}
        >
          <Text style={[styles.filterChipText, item.key === props.activeKey && styles.filterChipTextActive]}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function ActionGrid(props: { readonly actions: readonly ActionItem[] }): React.JSX.Element {
  return (
    <View style={styles.actionGrid}>
      {props.actions.map((action, index) => (
        <React.Fragment key={action.label}>
          <Pressable onPress={action.onPress} style={({ pressed }) => [styles.actionTile, pressed && styles.pressed]}>
            <View style={styles.actionIconBox}>
              <Feather color={appTheme.colors.textOnDark} name={action.icon} size={24} />
            </View>
            <Text style={styles.actionLabel}>{action.label}</Text>
          </Pressable>
          {index < props.actions.length - 1 ? <View style={styles.actionDivider} /> : null}
        </React.Fragment>
      ))}
    </View>
  );
}

export function ListRow(props: {
  readonly title: string;
  readonly subtitle?: string;
  readonly value?: string;
  readonly meta?: string;
  readonly icon?: FeatherIconName;
  readonly materialIcon?: MaterialIconName;
  readonly badge?: string;
  readonly onPress?: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      disabled={!props.onPress}
      onPress={props.onPress}
      style={({ pressed }) => [styles.listRow, pressed && props.onPress && styles.pressed]}
    >
      <View style={styles.listIcon}>
        {props.materialIcon ? (
          <MaterialCommunityIcons color={appTheme.colors.blueText} name={props.materialIcon} size={22} />
        ) : (
          <Feather color={appTheme.colors.blueText} name={props.icon ?? "circle"} size={20} />
        )}
      </View>
      <View style={styles.listMain}>
        <View style={styles.listTitleRow}>
          <Text numberOfLines={1} style={styles.listTitle}>{props.title}</Text>
          {props.badge ? <StatusPill label={props.badge} tone="blue" /> : null}
        </View>
        {props.subtitle ? <Text numberOfLines={1} style={styles.listSubtitle}>{props.subtitle}</Text> : null}
        {props.meta ? <Text numberOfLines={1} style={styles.listMeta}>{props.meta}</Text> : null}
      </View>
      {props.value ? <Text numberOfLines={2} style={styles.listValue}>{props.value}</Text> : null}
      {props.onPress ? <Feather color={appTheme.colors.iconMuted} name="chevron-right" size={18} /> : null}
    </Pressable>
  );
}

export function StatusPill(props: {
  readonly label: string;
  readonly tone?: "blue" | "purple" | "success" | "warning" | "danger" | "muted";
}): React.JSX.Element {
  const tone = props.tone ?? "muted";
  return (
    <View style={[styles.statusPill, pillStyleMap[tone]]}>
      <Text style={[styles.statusPillText, pillTextStyleMap[tone]]}>{props.label}</Text>
    </View>
  );
}

export function ProButton(props: {
  readonly title: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly tone?: "primary" | "outline" | "danger" | "ghost";
  readonly style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const tone = props.tone ?? "primary";
  return (
    <Pressable
      disabled={props.disabled || props.loading}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.proButton,
        buttonStyleMap[tone],
        pressed && !(props.disabled || props.loading) && styles.pressed,
        (props.disabled || props.loading) && styles.disabled,
        props.style
      ]}
    >
      {props.loading ? (
        <ActivityIndicator color={tone === "primary" ? appTheme.colors.textOnDark : appTheme.colors.textPrimary} />
      ) : (
        <Text style={[styles.proButtonText, buttonTextStyleMap[tone]]}>{props.title}</Text>
      )}
    </Pressable>
  );
}

export function ProField(props: {
  readonly label: string;
  readonly value: string;
  readonly placeholder: string;
  readonly onChangeText: (value: string) => void;
  readonly keyboardType?: KeyboardTypeOptions;
  readonly secureTextEntry?: boolean;
  readonly editable?: boolean;
}): React.JSX.Element {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{props.label}</Text>
      <TextInput
        autoCapitalize="none"
        autoCorrect={false}
        editable={props.editable ?? true}
        keyboardType={props.keyboardType}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor={appTheme.colors.textMuted}
        secureTextEntry={props.secureTextEntry}
        style={[styles.fieldInput, props.editable === false && styles.fieldInputDisabled]}
        value={props.value}
      />
    </View>
  );
}

export function ProModal(props: {
  readonly visible: boolean;
  readonly title: string;
  readonly subtitle?: string;
  readonly children: React.ReactNode;
  readonly onClose: () => void;
}): React.JSX.Element {
  return (
    <Modal animationType="fade" onRequestClose={props.onClose} transparent visible={props.visible}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View style={styles.sectionTextGroup}>
              <Text style={styles.modalTitle}>{props.title}</Text>
              {props.subtitle ? <Text style={styles.modalSubtitle}>{props.subtitle}</Text> : null}
            </View>
            <IconPressable icon="x" onPress={props.onClose} />
          </View>
          {props.children}
        </View>
      </View>
    </Modal>
  );
}

export function ProConfirmModal(props: {
  readonly visible: boolean;
  readonly title: string;
  readonly subtitle: string;
  readonly confirmTitle: string;
  readonly cancelTitle?: string;
  readonly tone?: "primary" | "danger";
  readonly rows?: readonly InfoRowItem[];
  readonly loading?: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}): React.JSX.Element {
  return (
    <ProModal onClose={props.onCancel} subtitle={props.subtitle} title={props.title} visible={props.visible}>
      {props.rows?.length ? <InfoRows rows={props.rows} /> : null}
      <View style={styles.confirmButtonRow}>
        <View style={styles.confirmButtonCell}>
          <ProButton onPress={props.onCancel} title={props.cancelTitle ?? "取消"} tone="outline" />
        </View>
        <View style={styles.confirmButtonCell}>
          <ProButton
            loading={props.loading}
            onPress={props.onConfirm}
            title={props.confirmTitle}
            tone={props.tone === "danger" ? "danger" : "primary"}
          />
        </View>
      </View>
    </ProModal>
  );
}

export function EmptyState(props: {
  readonly title: string;
  readonly subtitle?: string;
  readonly icon?: MaterialIconName;
}): React.JSX.Element {
  return (
    <View style={styles.emptyState}>
      <MaterialCommunityIcons color={appTheme.colors.textMuted} name={props.icon ?? "database-search-outline"} size={28} />
      <Text style={styles.emptyTitle}>{props.title}</Text>
      {props.subtitle ? <Text style={styles.emptySubtitle}>{props.subtitle}</Text> : null}
    </View>
  );
}

export function MiniSparkline(): React.JSX.Element {
  return (
    <View style={styles.sparkline}>
      {[10, 16, 13, 22, 18, 28, 25, 36, 31, 42].map((height, index) => (
        <View
          key={`spark-${index}-${height}`}
          style={[
            styles.sparkBar,
            { height },
            index > 5 ? styles.sparkBarPurple : styles.sparkBarBlue
          ]}
        />
      ))}
    </View>
  );
}

function SegmentButton(props: {
  readonly label: string;
  readonly active: boolean;
  readonly onPress?: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      disabled={!props.onPress}
      onPress={props.onPress}
      style={({ pressed }) => [styles.segmentButton, props.active && styles.segmentButtonActive, pressed && styles.pressed]}
    >
      <Text style={[styles.segmentText, props.active && styles.segmentTextActive]}>{props.label}</Text>
    </Pressable>
  );
}

function IconPressable(props: {
  readonly icon: FeatherIconName;
  readonly onPress?: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      disabled={!props.onPress}
      onPress={props.onPress}
      style={({ pressed }) => [styles.iconButton, pressed && props.onPress && styles.pressed]}
    >
      <Feather color={appTheme.colors.textPrimary} name={props.icon} size={22} />
    </Pressable>
  );
}

function metricToneStyle(tone: MetricItem["tone"]): object {
  if (tone === "blue") {
    return styles.metricValueBlue;
  }
  if (tone === "purple") {
    return styles.metricValuePurple;
  }
  if (tone === "success") {
    return styles.metricValueSuccess;
  }
  if (tone === "warning") {
    return styles.metricValueWarning;
  }
  if (tone === "danger") {
    return styles.metricValueDanger;
  }
  return {};
}

const styles = StyleSheet.create({
  screenContent: {
    gap: appTheme.spacing.section,
    padding: appTheme.spacing.page,
    paddingBottom: 36
  },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  brandWrap: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    minWidth: 92
  },
  brandText: {
    color: appTheme.colors.textPrimary,
    fontSize: 25,
    fontWeight: "900"
  },
  topSegment: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    padding: 3
  },
  segmentButton: {
    alignItems: "center",
    borderRadius: appTheme.radius.pill,
    minWidth: 74,
    paddingHorizontal: 18,
    paddingVertical: 11
  },
  segmentButtonActive: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surfaceStrong
  },
  segmentText: {
    color: appTheme.colors.textSecondary,
    fontSize: 16,
    fontWeight: "800"
  },
  segmentTextActive: {
    color: appTheme.colors.textOnDark
  },
  topActions: {
    flexDirection: "row",
    gap: 8,
    justifyContent: "flex-end",
    minWidth: 92
  },
  iconButton: {
    alignItems: "center",
    height: 40,
    justifyContent: "center",
    width: 40
  },
  pageHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10
  },
  pageHeaderText: {
    flex: 1,
    gap: 2
  },
  pageTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 30,
    fontWeight: "900"
  },
  pageSubtitle: {
    color: appTheme.colors.textSecondary,
    fontSize: 14,
    fontWeight: "600"
  },
  hologramCard: {
    ...darkSurfaceShadow,
    backgroundColor: appTheme.colors.surfaceStrong,
    borderColor: appTheme.colors.borderStrong,
    borderRadius: appTheme.radius.page,
    borderWidth: 1,
    minHeight: 188,
    overflow: "hidden"
  },
  hologramCardCompact: {
    minHeight: 142
  },
  hologramImageWrap: {
    flex: 1,
    minHeight: "100%"
  },
  hologramImage: {
    opacity: 0.52,
    transform: [{ scale: 1.2 }]
  },
  hologramDarkOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(3,4,8,0.72)"
  },
  hologramBlueOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(15,30,70,0.18)"
  },
  hologramContent: {
    gap: 16,
    padding: 20
  },
  infoCard: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    gap: 14,
    padding: 18
  },
  sectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  sectionTextGroup: {
    flex: 1,
    gap: 4
  },
  sectionTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 21,
    fontWeight: "900"
  },
  sectionSubtitle: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    lineHeight: 18
  },
  metricGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  metricCell: {
    backgroundColor: appTheme.colors.surfaceRaised,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flexBasis: "47%",
    flexGrow: 1,
    gap: 5,
    minWidth: 118,
    padding: 13
  },
  metricCellThree: {
    flexBasis: "30%",
    minWidth: 94
  },
  metricCellFour: {
    flexBasis: 0,
    flexGrow: 1,
    minWidth: 0,
    paddingHorizontal: 8
  },
  metricCellDark: {
    backgroundColor: "rgba(255,255,255,0.07)",
    borderColor: "rgba(255,255,255,0.12)"
  },
  metricLabel: {
    color: appTheme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "700"
  },
  metricLabelCompact: {
    fontSize: 10
  },
  metricLabelDark: {
    color: appTheme.colors.textOnDarkMuted
  },
  metricValue: {
    color: appTheme.colors.textPrimary,
    fontSize: 18,
    fontWeight: "900"
  },
  metricValueCompact: {
    fontSize: 16
  },
  metricValueDark: {
    color: appTheme.colors.textOnDark
  },
  metricValueBlue: {
    color: appTheme.colors.blueText
  },
  metricValuePurple: {
    color: appTheme.colors.purpleText
  },
  metricValueSuccess: {
    color: appTheme.colors.greenText
  },
  metricValueWarning: {
    color: appTheme.colors.warningText
  },
  metricValueDanger: {
    color: appTheme.colors.redText
  },
  metricHint: {
    color: appTheme.colors.textMuted,
    fontSize: 11
  },
  metricHintCompact: {
    fontSize: 10,
    lineHeight: 14
  },
  metricHintDark: {
    color: appTheme.colors.textOnDarkMuted
  },
  infoRows: {
    gap: 10
  },
  infoRow: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceRaised,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    minHeight: 50,
    paddingHorizontal: 13,
    paddingVertical: 10
  },
  infoRowDark: {
    backgroundColor: "rgba(255,255,255,0.07)",
    borderColor: "rgba(255,255,255,0.12)"
  },
  infoLabel: {
    color: appTheme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "800",
    minWidth: 82
  },
  infoLabelDark: {
    color: appTheme.colors.textOnDarkMuted
  },
  infoValueWrap: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "flex-end"
  },
  infoValue: {
    color: appTheme.colors.textPrimary,
    flexShrink: 1,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 18,
    textAlign: "right"
  },
  infoValueDark: {
    color: appTheme.colors.textOnDark
  },
  monoValue: {
    fontFamily: "monospace"
  },
  chipScroll: {
    gap: 8,
    paddingRight: 8
  },
  filterChip: {
    backgroundColor: appTheme.colors.surfaceRaised,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 9
  },
  filterChipActive: {
    backgroundColor: appTheme.colors.surfaceStrong,
    borderColor: appTheme.colors.surfaceStrong
  },
  filterChipText: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    fontWeight: "800"
  },
  filterChipTextActive: {
    color: appTheme.colors.textOnDark
  },
  actionGrid: {
    ...surfaceShadow,
    alignItems: "center",
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 16
  },
  actionTile: {
    alignItems: "center",
    flex: 1,
    gap: 8
  },
  actionIconBox: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceStrong,
    borderRadius: appTheme.radius.control,
    height: 54,
    justifyContent: "center",
    width: 54
  },
  actionLabel: {
    color: appTheme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "900"
  },
  actionDivider: {
    backgroundColor: appTheme.colors.border,
    height: 56,
    width: 1
  },
  listRow: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceRaised,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    minHeight: 74,
    padding: 12
  },
  listIcon: {
    alignItems: "center",
    backgroundColor: appTheme.colors.blueSoft,
    borderRadius: 15,
    height: 42,
    justifyContent: "center",
    width: 42
  },
  listMain: {
    flex: 1,
    gap: 4
  },
  listTitleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8
  },
  listTitle: {
    color: appTheme.colors.textPrimary,
    flex: 1,
    fontSize: 16,
    fontWeight: "900"
  },
  listSubtitle: {
    color: appTheme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "600"
  },
  listMeta: {
    color: appTheme.colors.textMuted,
    fontSize: 11
  },
  listValue: {
    color: appTheme.colors.textPrimary,
    fontSize: 13,
    fontWeight: "800",
    maxWidth: 112,
    textAlign: "right"
  },
  statusPill: {
    borderRadius: appTheme.radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 5
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "900"
  },
  pillBlue: {
    backgroundColor: appTheme.colors.blueSoft
  },
  pillBlueText: {
    color: appTheme.colors.blueText
  },
  pillPurple: {
    backgroundColor: appTheme.colors.purpleSoft
  },
  pillPurpleText: {
    color: appTheme.colors.purpleText
  },
  pillSuccess: {
    backgroundColor: appTheme.colors.greenSoft
  },
  pillSuccessText: {
    color: appTheme.colors.greenText
  },
  pillWarning: {
    backgroundColor: appTheme.colors.warningSoft
  },
  pillWarningText: {
    color: appTheme.colors.warningText
  },
  pillDanger: {
    backgroundColor: appTheme.colors.redSoft
  },
  pillDangerText: {
    color: appTheme.colors.redText
  },
  pillMuted: {
    backgroundColor: appTheme.colors.surfaceMuted
  },
  pillMutedText: {
    color: appTheme.colors.textSecondary
  },
  proButton: {
    alignItems: "center",
    borderRadius: appTheme.radius.control,
    justifyContent: "center",
    minHeight: 54,
    paddingHorizontal: 18
  },
  proButtonPrimary: {
    backgroundColor: appTheme.colors.surfaceStrong,
    borderColor: "rgba(45,109,246,0.44)",
    borderWidth: 1
  },
  proButtonOutline: {
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderWidth: 1
  },
  proButtonDanger: {
    backgroundColor: appTheme.colors.redSoft,
    borderColor: "#f0cfc8",
    borderWidth: 1
  },
  proButtonGhost: {
    backgroundColor: "transparent"
  },
  proButtonText: {
    fontSize: 16,
    fontWeight: "900"
  },
  proButtonTextLight: {
    color: appTheme.colors.textOnDark
  },
  proButtonTextDark: {
    color: appTheme.colors.textPrimary
  },
  proButtonTextDanger: {
    color: appTheme.colors.redText
  },
  fieldWrap: {
    gap: 8
  },
  fieldLabel: {
    color: appTheme.colors.textPrimary,
    fontSize: 13,
    fontWeight: "900"
  },
  fieldInput: {
    backgroundColor: appTheme.colors.surfaceRaised,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.control,
    borderWidth: 1,
    color: appTheme.colors.textPrimary,
    fontSize: 16,
    minHeight: 54,
    paddingHorizontal: 16
  },
  fieldInputDisabled: {
    backgroundColor: appTheme.colors.surfaceMuted,
    color: appTheme.colors.textSecondary
  },
  modalOverlay: {
    alignItems: "center",
    backgroundColor: "rgba(2,4,8,0.48)",
    flex: 1,
    justifyContent: "center",
    padding: 18
  },
  modalCard: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: 24,
    borderWidth: 1,
    gap: 16,
    maxHeight: "86%",
    padding: 18,
    width: "100%"
  },
  modalHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12
  },
  confirmButtonRow: {
    flexDirection: "row",
    gap: 12
  },
  confirmButtonCell: {
    flex: 1
  },
  modalTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 22,
    fontWeight: "900"
  },
  modalSubtitle: {
    color: appTheme.colors.textSecondary,
    fontSize: 13
  },
  emptyState: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceRaised,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 8,
    padding: 20
  },
  emptyTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "900"
  },
  emptySubtitle: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    textAlign: "center"
  },
  sparkline: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 4,
    height: 48
  },
  sparkBar: {
    borderRadius: 999,
    width: 5
  },
  sparkBarBlue: {
    backgroundColor: appTheme.colors.neonCyan
  },
  sparkBarPurple: {
    backgroundColor: appTheme.colors.neonPurple
  },
  disabled: {
    opacity: 0.45
  },
  pressed: {
    opacity: 0.78
  }
});

const pillStyleMap = {
  blue: styles.pillBlue,
  purple: styles.pillPurple,
  success: styles.pillSuccess,
  warning: styles.pillWarning,
  danger: styles.pillDanger,
  muted: styles.pillMuted
} as const;

const pillTextStyleMap = {
  blue: styles.pillBlueText,
  purple: styles.pillPurpleText,
  success: styles.pillSuccessText,
  warning: styles.pillWarningText,
  danger: styles.pillDangerText,
  muted: styles.pillMutedText
} as const;

const buttonStyleMap = {
  primary: styles.proButtonPrimary,
  outline: styles.proButtonOutline,
  danger: styles.proButtonDanger,
  ghost: styles.proButtonGhost
} as const;

const buttonTextStyleMap = {
  primary: styles.proButtonTextLight,
  outline: styles.proButtonTextDark,
  danger: styles.proButtonTextDanger,
  ghost: styles.proButtonTextDark
} as const;
