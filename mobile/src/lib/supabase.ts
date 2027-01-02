import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { isDemo } from './demoMode';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

// Platform-aware storage adapter.
// - Native (iOS/Android): SecureStore (encrypted keychain).
// - Web: localStorage (expo-secure-store has no methods on web).
const ExpoSecureStoreAdapter = {
  getItem: (key: string): Promise<string | null> => {
    if (Platform.OS === 'web') {
      return Promise.resolve(
        typeof window === 'undefined' ? null : window.localStorage.getItem(key),
      );
    }
    return SecureStore.getItemAsync(key);
  },
  setItem: (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
      return Promise.resolve();
    }
    return SecureStore.setItemAsync(key, value);
  },
  removeItem: (key: string): Promise<void> => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') window.localStorage.removeItem(key);
      return Promise.resolve();
    }
    return SecureStore.deleteItemAsync(key);
  },
};

// In demo mode no request leaves the phone. Signing out and renewing the real
// session still work: they carry no data of the demo.
const gatedFetch: typeof fetch = (input, init) => {
  if (!isDemo()) return fetch(input, init);
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  if (/\/auth\/v1\/(token|logout)/.test(url)) return fetch(input, init);
  // Loaded on use: the demo's data needs modules that import this file.
  const { demoFetch } = require('../features/demo/server') as typeof import('../features/demo/server');
  return demoFetch(input, init);
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: { fetch: gatedFetch },
  auth: {
    storage: ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    // Web: the SDK reads the tokens on an email link (password reset,
    // verification) from the address bar and fires PASSWORD_RECOVERY.
    // Native has no address bar: RootNavigator reads the deep link instead.
    detectSessionInUrl: Platform.OS === 'web',
  },
});