import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useTranslation } from 'react-i18next';
import FloatingDock, { type DockIcon } from '../components/FloatingDock';
import { useTheme } from '../theme/useTheme';
import {
  CoachIcon,
  InsightsIcon,
  ProfileIcon,
  QuestsIcon,
  TodayIcon,
} from '../components/icons';
import TodayScreenBase from '../screens/TodayScreen';
import QuestsScreenBase from '../screens/QuestsScreen';
import CoachScreenBase from '../screens/CoachScreen';
import InsightsScreenBase from '../screens/InsightsScreen';
import ProfileScreenBase from '../screens/ProfileScreen';
import { withTabTransition } from '../components/TabScene';
import { playHaptic } from '../lib/haptics';
import { launchHero } from '../lib/hero';
import type { MainTabParamList } from './types';

// Each tab rises into place on focus (custom transition, UI thread).
const TodayScreen = withTabTransition(TodayScreenBase);
const QuestsScreen = withTabTransition(QuestsScreenBase);
const CoachScreen = withTabTransition(CoachScreenBase);
const InsightsScreen = withTabTransition(InsightsScreenBase);
const ProfileScreen = withTabTransition(ProfileScreenBase);

const Tab = createBottomTabNavigator<MainTabParamList>();

const ICONS: Record<keyof MainTabParamList, DockIcon> = {
  Today: TodayIcon,
  Quests: QuestsIcon,
  Coach: CoachIcon,
  Insights: InsightsIcon,
  Profile: ProfileIcon,
};

export function MainTabs() {
  useTheme();
  const { t } = useTranslation();
  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingDock {...props} icons={ICONS} />}
      screenListeners={({ navigation, route }) => ({
        tabPress: (e) => {
          const state = navigation.getState();
          const current = state.routes[state.index]?.name;
          if (current === route.name) return;
          playHaptic('tab');
          // Today -> Profile: the avatar flies across (components/Hero).
          // Hold the switch until Today's avatar is measured (a frame).
          if (current === 'Today' && route.name === 'Profile') {
            e.preventDefault();
            launchHero('avatar').then(() => navigation.navigate('Profile'));
          }
        },
      })}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Today" component={TodayScreen} options={{ title: t('tabs.today') }} />
      <Tab.Screen name="Quests" component={QuestsScreen} options={{ title: t('tabs.quests') }} />
      <Tab.Screen name="Coach" component={CoachScreen} options={{ title: t('tabs.coach') }} />
      <Tab.Screen name="Insights" component={InsightsScreen} options={{ title: t('tabs.insights') }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: t('tabs.profile') }} />
    </Tab.Navigator>
  );
}

export default MainTabs;
