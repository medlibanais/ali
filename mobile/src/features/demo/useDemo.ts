import { useCallback } from 'react';
import { useToast } from '../../components/Toast';
import { DEMO_USER_ID, setDemo } from '../../lib/demoMode';
import { demoOpened, demoStarted, restoreSession, sessionSwitching } from '../../store/slices/authSlice';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { resetDemoServer } from './server';

export interface DemoControls {
  active: boolean;
  start: () => void;
  stop: () => void;
}

/**
 * Demo mode is a switch of account: the store treats the sample person as
 * somebody else signing in, so it clears the real data from memory first, and
 * the same the other way round.
 */
export function useDemo(): DemoControls {
  const dispatch = useAppDispatch();
  // An "Undo" left on screen would act on the other account.
  const { hideToast } = useToast();
  const active = useAppSelector((state) => state.auth.userId === DEMO_USER_ID);
  const start = useCallback(() => {
    hideToast();
    setDemo(true);
    resetDemoServer();
    dispatch(demoStarted());
    // One frame without screens: they start fresh, with the sample data.
    setTimeout(() => dispatch(demoOpened()), 50);
  }, [dispatch, hideToast]);
  const stop = useCallback(() => {
    hideToast();
    // Screens leave first, so none of them asks the real server for the demo.
    dispatch(sessionSwitching());
    setDemo(false);
    resetDemoServer();
    dispatch(restoreSession());
  }, [dispatch, hideToast]);
  return { active, start, stop };
}
