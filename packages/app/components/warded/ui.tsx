import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { warded, wardedFonts } from '../../theme-warded';

interface BtnProps {
  label: string;
  sub?: string;
  color?: string;
  onPress: () => void;
  disabled?: boolean;
  filled?: boolean;
  selected?: boolean;
  align?: 'center' | 'left';
  style?: StyleProp<ViewStyle>;
}

/** Bouton du jeu : cible tactile d'au moins 44 points et libellé lu par les lecteurs d'écran. */
export function Btn({ label, sub, color = warded.accent, onPress, disabled, filled, selected, align = 'center', style }: BtnProps) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={sub ? `${label}. ${sub}` : label}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.btn,
        { borderColor: color + (filled || selected ? '' : '90'), backgroundColor: filled ? color : selected ? color + '30' : warded.bgCard },
        align === 'left' && { alignItems: 'flex-start' },
        disabled && styles.disabled,
        style,
      ]}
    >
      <Text style={[styles.btnText, { color: filled ? '#14110a' : color, textAlign: align }]}>{label}</Text>
      {!!sub && <Text style={[styles.btnSub, { textAlign: align }, filled && { color: '#14110acc' }]}>{sub}</Text>}
    </TouchableOpacity>
  );
}

/** Petit bouton rond ou icône, avec une description obligatoire. */
export function IconBtn({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.icon}>
      <Text style={styles.iconText}>{icon}</Text>
    </TouchableOpacity>
  );
}

/** Fenêtre centrée au-dessus du jeu. */
export function Modal({ children, onBackdrop, tint }: { children: ReactNode; onBackdrop?: () => void; tint?: string }) {
  return (
    <View style={[styles.overlay, tint ? { backgroundColor: tint } : null]} accessibilityViewIsModal>
      {onBackdrop && (
        <TouchableOpacity accessibilityLabel="Fermer" style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onBackdrop} />
      )}
      <View style={styles.card}>
        <ScrollView contentContainerStyle={styles.cardContent}>{children}</ScrollView>
      </View>
    </View>
  );
}

export function Title({ children, color = warded.accent }: { children: ReactNode; color?: string }) {
  return <Text accessibilityRole="header" style={[styles.title, { color }]}>{children}</Text>;
}

export function Body({ children, color = warded.text, center }: { children: ReactNode; color?: string; center?: boolean }) {
  return <Text style={[styles.body, { color }, center && { textAlign: 'center' }]}>{children}</Text>;
}

export function Label({ children, color = warded.textDim }: { children: ReactNode; color?: string }) {
  return <Text style={[styles.label, { color }]}>{children}</Text>;
}

/** Question avant une action qu'on ne peut pas annuler. Fonctionne aussi dans un navigateur. */
export function Confirm({ title, text, action, onConfirm, onCancel }: {
  title: string; text: string; action: string; onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <Modal onBackdrop={onCancel}>
      <Title>{title}</Title>
      <Body center>{text}</Body>
      <Btn label="Annuler" color={warded.text} onPress={onCancel} />
      <Btn label={action} color={warded.danger} onPress={onConfirm} />
    </Modal>
  );
}

export const TONE_COLORS = { good: warded.success, bad: warded.danger, neutral: warded.textDim } as const;
export const TONE_ICONS = { good: '🛡', bad: '💥', neutral: '•' } as const;

const styles = StyleSheet.create({
  btn: {
    minHeight: 46, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9,
    alignItems: 'center', justifyContent: 'center', gap: 2,
  },
  btnText: { fontSize: wardedFonts.md, fontWeight: 'bold' },
  btnSub: { fontSize: wardedFonts.xs, color: warded.textDim, lineHeight: 16 },
  disabled: { opacity: 0.6 },
  icon: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: warded.bgCard, borderWidth: 1, borderColor: warded.border,
  },
  iconText: { fontSize: 18, color: warded.text },
  overlay: {
    ...StyleSheet.absoluteFillObject, zIndex: 80, alignItems: 'center', justifyContent: 'center',
    padding: 20, backgroundColor: 'rgba(0,0,0,0.8)',
  },
  card: {
    width: '100%', maxWidth: 420, maxHeight: '92%', backgroundColor: warded.bgCard,
    borderRadius: 18, borderWidth: 1, borderColor: warded.border, overflow: 'hidden',
  },
  cardContent: { padding: 20, gap: 12 },
  title: { fontSize: wardedFonts.xl, fontWeight: 'bold', textAlign: 'center' },
  body: { fontSize: wardedFonts.md, lineHeight: 22 },
  label: { fontSize: wardedFonts.xs, fontWeight: 'bold', letterSpacing: 0.8, textTransform: 'uppercase' },
});
