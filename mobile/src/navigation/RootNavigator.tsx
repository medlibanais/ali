import React, { useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { useStore } from 'react-redux';
import { markFirstScreenPainted } from '../lib/bootSplash';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { loadPlanning } from '../features/planning/store';
import { useLanguageSync } from '../i18n/useLanguageSync';
import { supabase } from '../lib/supabase';
import { createQueryClient } from '../lib/queryClient';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  logout,
  passwordRecoveryDetected,
  restoreSession,
  sessionExpired,
  startPasswordRecovery,
} from '../store/slices/authSlice';
import type { RootState } from '../store';
import { isPasswordRecoveryLink } from '../lib/authLink';
import { colors, themed } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

import SplashScreen, { ProfileUnavailableScreen } from '../screens/SplashScreen';
import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import ForgotPasswordScreen from '../screens/ForgotPasswordScreen';
import ResetPasswordScreen from '../screens/ResetPasswordScreen';
import VerifyEmailScreen from '../screens/VerifyEmailScreen';
import OnboardingScreen from '../screens/OnboardingScreen';
import AvatarCreatorScreen from '../screens/AvatarCreatorScreen';
import AiAvatarScreen from '../screens/AiAvatarScreen';
import AchievementsScreen from '../screens/AchievementsScreen';
import NotificationSettingsScreen from '../screens/NotificationSettingsScreen';
import TermsOfServiceScreen from '../screens/TermsOfServiceScreen';
import PrivacyPolicyScreen from '../screens/PrivacyPolicyScreen';
import QuestDetailScreen from '../screens/QuestDetailScreen';
import TimezonePickerScreen from '../screens/TimezonePickerScreen';
import EditPhotoScreen from '../screens/EditPhotoScreen';
import FriendsScreen from '../screens/FriendsScreen';
import PartyQuestsScreen from '../screens/PartyQuestsScreen';
import PartyQuestScreen from '../screens/PartyQuestScreen';
import PartyInviteScreen from '../screens/PartyInviteScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import { useNotificationBanner } from '../features/notifications/api';
import AppLockGate from '../features/appLock/AppLockGate';
import { useRedeemPendingInvite } from '../features/friends/useInviteLinks';
import MainTabs from './MainTabs';
import type {
  AppStackParamList,
  AuthStackParamList,
  OnboardingStackParamList,
} from './types';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const OnboardingStack =
  createNativeStackNavigator<OnboardingStackParamList>();
const AppStack = createNativeStackNavigator<AppStackParamList>();

const hiddenOptions = themed(() => ({
  headerShown: false,
  contentStyle: { backgroundColor: colors.paper },
}));

const titledOptions = themed(() => ({
  contentStyle: { backgroundColor: colors.paper },
  headerStyle: { backgroundColor: colors.paper },
  headerTintColor: colors.ink,
  headerShadowVisible: false,
  headerBackTitleVisible: false,
}));

// Pushed screens slide in from the right like game menus (the Android
// default is a plain fade). Runs natively in react-native-screens.
const appStackOptions = themed(() => ({
  ...titledOptions,
  animation: 'slide_from_right' as const,
}));

function AuthNavigator({ initialRouteName }: { initialRouteName?: keyof AuthStackParamList }) {
  useTheme();
  const { t } = useTranslation();
  return (
    <AuthStack.Navigator screenOptions={hiddenOptions} initialRouteName={initialRouteName}>
      <AuthStack.Screen
        name="Login"
        component={LoginScreen}
        options={{ title: t('common.appName') }}
      />
      <AuthStack.Screen
        name="Register"
        component={RegisterScreen}
        options={{ title: t('nav.createAccount') }}
      />
      <AuthStack.Screen
        name="ForgotPassword"
        component={ForgotPasswordScreen}
        options={{ title: t('nav.resetPassword') }}
      />
      <AuthStack.Screen
        name="ResetPassword"
        component={ResetPasswordScreen}
        options={{ title: t('nav.newPassword') }}
      />
      <AuthStack.Screen
        name="VerifyEmail"
        component={VerifyEmailScreen}
        options={{ title: t('nav.verifyEmail') }}
      />
    </AuthStack.Navigator>
  );
}

function OnboardingNavigator() {
  useTheme();
  const { t } = useTranslation();
  return (
    <OnboardingStack.Navigator screenOptions={hiddenOptions}>
      <OnboardingStack.Screen
        name="Onboarding"
        component={OnboardingScreen}
        options={{ title: t('nav.aboutYou') }}
      />
      <OnboardingStack.Screen
        name="AiAvatar"
        component={AiAvatarScreen}
        options={{ ...titledOptions, headerShown: true, title: t('nav.futureSelf') }}
      />
      <OnboardingStack.Screen
        name="AvatarCreator"
        component={AvatarCreatorScreen}
        options={{ title: t('nav.futureSelf'), headerShown: false }}
      />
    </OnboardingStack.Navigator>
  );
}

function AppNavigator() {
  useTheme();
  useNotificationBanner();
  useLanguageSync();
  useRedeemPendingInvite();
  const { t } = useTranslation();
  return (
    <AppStack.Navigator screenOptions={appStackOptions}>
      <AppStack.Screen
        name="MainTabs"
        component={MainTabs}
        options={{ headerShown: false, title: t('common.appName') }}
      />
      <AppStack.Screen
        name="Achievements"
        component={AchievementsScreen}
        options={{ title: t('nav.achievements') }}
      />
      <AppStack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ title: t('nav.notifications') }}
      />
      <AppStack.Screen
        name="NotificationSettings"
        component={NotificationSettingsScreen}
        options={{ title: t('nav.notificationSettings') }}
      />
      <AppStack.Screen
        name="TermsOfService"
        component={TermsOfServiceScreen}
        options={{ title: t('nav.terms') }}
      />
      <AppStack.Screen
        name="PrivacyPolicy"
        component={PrivacyPolicyScreen}
        options={{ title: t('nav.privacy') }}
      />
      <AppStack.Screen
        name="QuestDetail"
        component={QuestDetailScreen}
        options={{ presentation: 'modal', title: t('nav.quest') }}
      />
      <AppStack.Screen
        name="TimezonePicker"
        component={TimezonePickerScreen}
        options={{ title: t('nav.timezone') }}
      />
      <AppStack.Screen
        name="AvatarCreator"
        component={AvatarCreatorScreen}
        options={{ title: t('nav.yourAvatar'), headerShown: false }}
      />
      <AppStack.Screen
        name="AiAvatar"
        component={AiAvatarScreen}
        options={{ title: t('nav.aiAvatar') }}
      />
      <AppStack.Screen
        name="EditPhoto"
        component={EditPhotoScreen}
        options={{ title: t('nav.profilePhoto') }}
      />
      <AppStack.Screen
        name="Friends"
        component={FriendsScreen}
        options={{ title: t('nav.friends') }}
      />
      <AppStack.Screen
        name="PartyQuests"
        component={PartyQuestsScreen}
        options={{ title: 'Party quests' }}
      />
      <AppStack.Screen
        name="PartyQuest"
        component={PartyQuestScreen}
        options={{ title: 'Party' }}
      />
      <AppStack.Screen
        name="PartyInvite"
        component={PartyInviteScreen}
        options={{ title: 'Party invite' }}
      />
    </AppStack.Navigator>
  );
}

function AccountNavigator() {
  const dispatch = useAppDispatch();
  useEffect(() => { dispatch(loadPlanning()); }, [dispatch]);
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <AppNavigator />
    </QueryClientProvider>
  );
}

export function RootNavigator() {
  const dispatch = useAppDispatch();
  const status = useAppSelector((state) => state.auth.status);
  const userId = useAppSelector((state) => state.auth.userId);
  const recovery = useAppSelector((state) => state.auth.recovery);
  const store = useStore<RootState>();

  useEffect(() => {
    // A password reset link (cold start or while the app is open) opens the
    // new-password screen. Web reads the address bar: the tokens are in the
    // #hash, which Linking.getInitialURL() may not keep.
    const handleUrl = (url: string | null) => {
      if (isPasswordRecoveryLink(url)) dispatch(startPasswordRecovery({ url }));
    };
    if (Platform.OS === 'web') {
      handleUrl(typeof window === 'undefined' ? null : window.location.href);
    } else {
      Linking.getInitialURL().then(handleUrl).catch(() => undefined);
    }
    const linkSub =
      Platform.OS === 'web' ? null : Linking.addEventListener('url', ({ url }) => handleUrl(url));

    dispatch(restoreSession());

    // Keep redux in sync with Supabase auth events (sign-out elsewhere,
    // token refresh failure, email verification creating a session).
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        dispatch(passwordRecoveryDetected());
      } else if (event === 'SIGNED_OUT' || (!session && event === 'TOKEN_REFRESHED')) {
        dispatch(sessionExpired());
      } else if (event === 'SIGNED_IN' && session) {
        // The reset link signs in too: stay on the new-password screen.
        if (store.getState().auth.recovery !== 'none') return;
        dispatch(restoreSession());
      }
    });
    return () => {
      subscription.unsubscribe();
      linkSub?.remove();
    };
  }, [dispatch, store]);

  // Opened from a "forgot password" email: the sign-in stack, on the
  // new-password screen, whatever the session says. Same element as the
  // signed-out branch, so leaving the reset keeps the stack (no remount).
  if (recovery !== 'none' || status === 'unauthenticated') {
    return (
      <View style={styles.fill} onLayout={onAuthPainted}>
        <AuthNavigator initialRouteName={recovery !== 'none' ? 'ResetPassword' : undefined} />
      </View>
    );
  }

  switch (status) {
    case 'restoring':
      return <SplashScreen />;
    case 'profileUnavailable':
      return (
        <View style={styles.fill} onLayout={onAuthPainted}>
          <ProfileUnavailableScreen
            onRetry={() => dispatch(restoreSession())}
            onSignOut={() => dispatch(logout())}
          />
        </View>
      );
    case 'needsOnboarding':
      return (
        <View style={styles.fill} onLayout={onOnboardingPainted}>
          <OnboardingNavigator />
        </View>
      );
    case 'ready':
      return (
        <AppLockGate key={userId}>
          <AccountNavigator />
        </AppLockGate>
      );
  }
}

export default RootNavigator;

// Signed-out and onboarding launches hide the native splash once their
// first screen is laid out; signed-in launches wait for Today instead.
const onAuthPainted = () => markFirstScreenPainted('auth');
const onOnboardingPainted = () => markFirstScreenPainted('onboarding');

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
