import { Platform, Vibration } from 'react-native';

export type HapticStyle = 'light' | 'medium' | 'success';

/**
 * Zero-dependency cross-platform tactile feedback using built-in Vibration.
 * Safely no-ops on web and ignores unsupported devices.
 */
export function triggerHaptic(style: HapticStyle = 'light'): void {
  if (Platform.OS === 'web') return;
  try {
    if (style === 'success') {
      Vibration.vibrate(Platform.OS === 'android' ? [0, 14, 40, 18] : 20);
    } else if (style === 'medium') {
      Vibration.vibrate(18);
    } else {
      Vibration.vibrate(10);
    }
  } catch {
    // Ignore devices where vibration is unavailable or restricted.
  }
}
