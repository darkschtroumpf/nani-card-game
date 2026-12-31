import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/** Petite vibration de confirmation, sans effet dans un navigateur. */
export function buzz(kind: 'light' | 'heavy' | 'success' | 'error' = 'light'): void {
  if (Platform.OS === 'web') return;
  const run =
    kind === 'light' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      : kind === 'heavy' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
        : Haptics.notificationAsync(kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error);
  run.catch(() => {});
}
