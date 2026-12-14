import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const key = 'castello.biometric-login.v1';
const savedKey = '@castello:biometric-login-ready';
const legacyKey = '@castello:biometric_saved_creds_v4';

const options: SecureStore.SecureStoreOptions = {
  keychainService: 'castello.biometric-login',
  keychainAccessible: SecureStore.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
  requireAuthentication: true,
  authenticationPrompt: 'Confirmar a identidade no Castello',
};

export function canUseBiometricLogin() {
  try {
    return SecureStore.canUseBiometricAuthentication();
  } catch {
    return false;
  }
}

export function getBiometricLoginProfile() {
  return AsyncStorage.getItem(savedKey);
}

export async function hasSavedBiometricLogin() {
  return Boolean(await getBiometricLoginProfile());
}

export async function removeBiometricLogin() {
  await AsyncStorage.multiRemove([savedKey, legacyKey]);
  if (await SecureStore.isAvailableAsync()) await SecureStore.deleteItemAsync(key, options);
}

export async function saveBiometricLogin(employeeId: string, email: string, code: string) {
  if (!canUseBiometricLogin()) throw new Error('Configure a impressão digital ou o Face ID neste dispositivo.');
  await removeBiometricLogin();
  await SecureStore.setItemAsync(key, JSON.stringify({ email, code }), options);
  await AsyncStorage.setItem(savedKey, employeeId);
}

export async function readBiometricLogin(): Promise<{ email: string; code: string; employeeId: string | null } | null> {
  const profile = await getBiometricLoginProfile();
  if (!profile) return null;

  const stored = await SecureStore.getItemAsync(key, options);
  if (!stored) {
    await AsyncStorage.removeItem(savedKey);
    return null;
  }

  const credentials = JSON.parse(stored);
  if (typeof credentials.email !== 'string' || typeof credentials.code !== 'string'
    || !credentials.email || !credentials.code) {
    await AsyncStorage.removeItem(savedKey);
    return null;
  }
  return { email: credentials.email, code: credentials.code, employeeId: profile === '1' ? null : profile };
}
