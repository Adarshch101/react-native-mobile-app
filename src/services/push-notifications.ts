import Constants from 'expo-constants';
import * as Device from 'expo-device';
import {
  AndroidImportance,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import { Platform } from 'react-native';
import { requireSupabase } from '../lib/supabase';

export function pushSetupIssue(): string | null {
  if (Platform.OS === 'web') return 'Product alerts need the iOS or Android app.';
  if (!Device.isDevice) return 'Push notifications require a physical iOS or Android device.';
  if (!getProjectId()) return 'Add EXPO_PUBLIC_EAS_PROJECT_ID to your .env and rebuild the native app.';
  return null;
}

function getProjectId(): string | undefined {
  return Constants.easConfig?.projectId ?? process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
}

async function getCurrentPushToken(permissionMustAlreadyBeGranted: boolean): Promise<string | null> {
  const issue = pushSetupIssue();
  if (issue) {
    if (permissionMustAlreadyBeGranted) return null;
    throw new Error(issue);
  }

  let permission = await getPermissionsAsync();
  if (!permission.granted && !permissionMustAlreadyBeGranted) {
    permission = await requestPermissionsAsync();
  }
  if (!permission.granted) {
    if (permissionMustAlreadyBeGranted) return null;
    throw new Error(
      permission.canAskAgain
        ? 'Notification permission was not granted.'
        : 'Notifications are disabled for this app in device settings.',
    );
  }

  const projectId = getProjectId();
  if (!projectId) throw new Error('Expo project ID is missing.');
  if (Platform.OS === 'android') {
    await setNotificationChannelAsync('default', {
      name: 'Product updates',
      importance: AndroidImportance.DEFAULT,
    });
  }
  const { data } = await getExpoPushTokenAsync({ projectId });
  return data;
}

export async function registerCurrentPushToken(): Promise<void> {
  const token = await getCurrentPushToken(false);
  if (!token) throw new Error('Could not register a push notification token.');
  const platform = Platform.OS;
  if (platform !== 'ios' && platform !== 'android') {
    throw new Error('Push notifications are only supported on iOS and Android.');
  }
  const { error } = await requireSupabase()
    .from('push_tokens')
    .upsert(
      { expo_push_token: token, platform },
      { onConflict: 'user_id,expo_push_token', ignoreDuplicates: true },
    );
  if (error) throw error;
}

export async function unregisterCurrentPushToken(): Promise<void> {
  const token = await getCurrentPushToken(true);
  if (!token) return;
  const { error } = await requireSupabase()
    .from('push_tokens')
    .delete()
    .eq('expo_push_token', token);
  if (error) throw error;
}
