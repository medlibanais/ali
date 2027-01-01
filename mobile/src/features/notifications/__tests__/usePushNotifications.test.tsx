import React from 'react';
import { act, create } from 'react-test-renderer';
import * as Notifications from 'expo-notifications';
import type { NavigationContainerRefWithCurrent } from '@react-navigation/native';
import type { RootParamList } from '../../../navigation/types';
import { usePushNotifications } from '../usePushNotifications';

jest.mock('react-native/Libraries/Utilities/Platform', () => ({
  OS: 'android',
  select: (o: Record<string, unknown>) => o.android ?? o.default,
}));
jest.mock('expo-notifications', () => ({
  getLastNotificationResponseAsync: jest.fn(),
  addNotificationResponseReceivedListener: () => ({ remove: () => undefined }),
  addPushTokenListener: () => ({ remove: () => undefined }),
}));
jest.mock('../../../lib/notifications', () => ({ registerDeviceForPush: () => Promise.resolve() }));
jest.mock('../../../lib/afterInteractions', () => ({
  runAfterInteractionsOrTimeout: () => ({ cancel: () => undefined }),
}));

async function openedBy(identifier: string | null, data: unknown): Promise<unknown[][]> {
  const navigate = jest.fn();
  const nav = { navigate, isReady: () => true } as unknown as NavigationContainerRefWithCurrent<RootParamList>;
  jest
    .mocked(Notifications.getLastNotificationResponseAsync)
    .mockResolvedValue({ notification: { request: { identifier, content: { data } } } } as Notifications.NotificationResponse);
  function Host() {
    usePushNotifications(nav, 'u1', true, true, false);
    return null;
  }
  await act(async () => {
    create(<Host />);
  });
  return navigate.mock.calls;
}

it('opens the screen of a tapped notification', async () => {
  expect(await openedBy('0:17', { type: 'friend_request' })).toEqual([['Friends', undefined]]);
  expect(await openedBy('0:18', { type: 'weekly_report' })).toEqual([['Notifications']]);
});

it('stays on Today when the launch only carried extras', async () => {
  expect(await openedBy(null, { from: 'launcher' })).toEqual([]);
});
