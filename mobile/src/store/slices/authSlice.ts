import i18n from '../../i18n';
import { clearAllInterviews, clearInterview } from '../../features/interview/interview';
import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Platform } from 'react-native';
import { DEMO_USER_ID, isDemo, setDemo } from '../../lib/demoMode';
import { supabase } from '../../lib/supabase';
import { unregisterDeviceForPush } from '../../lib/notifications';
import { clearPortraits } from '../../avatar/renderCache';
import {
  rememberOnboardingCompleted,
  wasOnboardingCompleted,
} from '../../lib/onboardingCache';
import { parseAuthLink } from '../../lib/authLink';

export type AuthStatus =
  | 'restoring'
  | 'unauthenticated'
  | 'needsOnboarding'
  /** Signed in, but the profile could not be read and nothing is cached. */
  | 'profileUnavailable'
  | 'ready';

/**
 * Password reset link flow. Anything but 'none' shows the "set a new
 * password" screen, whatever the sign-in status, so the recovery session the
 * link creates never drops the user into the app (or back on Login).
 */
export type RecoveryState = 'none' | 'checking' | 'ready' | 'invalid';

export interface AuthState {
  status: AuthStatus;
  userId: string | null;
  email: string | null;
  busy: boolean;
  error: string | null;
  /** Invite code carried from a deep link / register screen until redeemed. */
  pendingInviteCode: string | null;
  recovery: RecoveryState;
}

const initialState: AuthState = {
  status: 'restoring',
  userId: null,
  email: null,
  busy: false,
  error: null,
  pendingInviteCode: null,
  recovery: 'none',
};

/**
 * Whether this account finished onboarding. A failed read (offline, server
 * error) is NOT "unfinished": a returning user who finished on this device
 * goes on to Today with cached data, anyone else gets a retry screen.
 */
async function getOnboardingCompleted(userId: string): Promise<boolean | null> {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('onboarding_completed')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw error;
    const completed = data?.onboarding_completed ?? false;
    if (completed) rememberOnboardingCompleted(userId);
    return completed;
  } catch {
    return wasOnboardingCompleted(userId) ? true : null;
  }
}

function authErrorMessage(error: { message?: string } | null, fallback: string): string {
  const msg = error?.message?.toLowerCase() ?? '';
  if (msg.includes('invalid login credentials')) return i18n.t('authErrors.badCredentials');
  if (msg.includes('email not confirmed')) return i18n.t('authErrors.verifyFirst');
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return i18n.t('authErrors.tooMany');
  }
  if (msg.includes('already registered') || msg.includes('already been registered')) {
    return i18n.t('authErrors.emailExists');
  }
  return error?.message ?? fallback;
}

/** Where email links (verify / reset) should return the user. */
export function emailRedirect(path: 'verify-email' | 'reset-password'): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/${path}`;
  }
  return `prayerlock://${path}`;
}

export const restoreSession = createAsyncThunk<
  { userId: string; email: string | null; onboardingCompleted: boolean | null } | null,
  void
>('auth/restoreSession', async () => {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user) {
    // The session ended while the app was closed. An error can also mean "no
    // connection to refresh it": then the session, and the answers, are kept.
    if (!error) clearAllInterviews();
    return null;
  }
  const onboardingCompleted = await getOnboardingCompleted(user.id);
  return { userId: user.id, email: user.email ?? null, onboardingCompleted };
  // The browser reports a sign-in each time its tab is opened again. That must
  // not pull the demo back into the real account halfway.
}, { condition: () => !isDemo() });

export const login = createAsyncThunk<
  { userId: string; email: string | null; onboardingCompleted: boolean | null },
  { email: string; password: string },
  { rejectValue: string }
>('auth/login', async ({ email, password }, { rejectWithValue }) => {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error || !data.user) {
    return rejectWithValue(authErrorMessage(error, i18n.t('authErrors.signInFailed')));
  }
  const onboardingCompleted = await getOnboardingCompleted(data.user.id);
  return {
    userId: data.user.id,
    email: data.user.email ?? null,
    onboardingCompleted,
  };
});

export const register = createAsyncThunk<
  { email: string; needsVerification: boolean },
  { email: string; password: string },
  { rejectValue: string }
>('auth/register', async ({ email, password }, { rejectWithValue }) => {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: emailRedirect('verify-email') },
  });
  if (error) {
    return rejectWithValue(authErrorMessage(error, i18n.t('authErrors.createFailed')));
  }
  // Supabase returns a user with no session when email confirmation is on.
  return {
    email,
    needsVerification: !data.session,
  };
});

export const sendPasswordReset = createAsyncThunk<
  void,
  { email: string },
  { rejectValue: string }
>('auth/sendPasswordReset', async ({ email }, { rejectWithValue }) => {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: emailRedirect('reset-password'),
  });
  if (error) {
    return rejectWithValue(authErrorMessage(error, i18n.t('authErrors.resetFailed')));
  }
});

export const updatePassword = createAsyncThunk<
  void,
  { password: string },
  { rejectValue: string }
>('auth/updatePassword', async ({ password }, { rejectWithValue }) => {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return rejectWithValue(authErrorMessage(error, i18n.t('authErrors.updatePasswordFailed')));
  }
});

/**
 * Turn the reset link into a recovery session. Handles every shape Supabase
 * can send (see lib/authLink.ts). Resolves true when the user may now set a
 * new password.
 */
export const startPasswordRecovery = createAsyncThunk<boolean, { url: string | null }>(
  'auth/startPasswordRecovery',
  async ({ url }) => {
    const link = url ? parseAuthLink(url) : null;
    if (Platform.OS === 'web') {
      // detectSessionInUrl: getSession() waits until the SDK has read the
      // link's tokens (#access_token or ?code) and fired PASSWORD_RECOVERY.
      const {
        data: { session },
      } = await supabase.auth.getSession();
      // Drop the tokens from the address bar (and browser history).
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', '/reset-password');
      }
      return !link?.error && session !== null;
    }
    if (link?.error) return false;
    try {
      if (link?.code) {
        const { error } = await supabase.auth.exchangeCodeForSession(link.code);
        if (error) throw error;
        return true;
      }
      if (link?.tokenHash) {
        const { error } = await supabase.auth.verifyOtp({
          token_hash: link.tokenHash,
          type: 'recovery',
        });
        if (error) throw error;
        return true;
      }
      if (link?.accessToken && link.refreshToken) {
        const { error } = await supabase.auth.setSession({
          access_token: link.accessToken,
          refresh_token: link.refreshToken,
        });
        if (error) throw error;
        return true;
      }
      // No token on the link: only fine if a recovery session already exists.
      const {
        data: { session },
      } = await supabase.auth.getSession();
      return session !== null;
    } catch {
      return false;
    }
  },
);

/** Reset done or abandoned: drop the recovery session on this device. */
export const leavePasswordRecovery = createAsyncThunk<
  boolean,
  void,
  { state: { auth: AuthState } }
>('auth/leavePasswordRecovery', async (_, { getState }) => {
  // A dead link created no session: leave whoever is signed in alone.
  if (getState().auth.recovery !== 'ready') return false;
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  return true;
});

export const resendVerification = createAsyncThunk<
  void,
  { email: string },
  { rejectValue: string }
>('auth/resendVerification', async ({ email }, { rejectWithValue }) => {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: emailRedirect('verify-email') },
  });
  if (error) {
    return rejectWithValue(authErrorMessage(error, i18n.t('authErrors.resendFailed')));
  }
});

export const logout = createAsyncThunk<
  void,
  void,
  { state: { auth: AuthState } }
>('auth/logout', async (_, { getState }) => {
  // An unfinished interview can hold a religion: it leaves with its owner.
  const { userId } = getState().auth;
  if (isDemo()) {
    // Signing out from the demo signs the real person out: from here on the
    // steps below must reach the real server and the real storage.
    setDemo(false);
    clearAllInterviews();
  } else if (userId) clearInterview(userId);
  // Stop this phone getting the signed-out user's pushes (never throws).
  await unregisterDeviceForPush();
  // The next person must not see this one's avatar while theirs draws.
  await clearPortraits();
  // Signing out must always work, even offline or with an expired token.
  // A global sign-out that fails keeps the local session, so fall back to
  // clearing it on this device only.
  try {
    const { error } = await supabase.auth.signOut();
    if (error) await supabase.auth.signOut({ scope: 'local' });
  } catch {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionExpired(state) {
      state.status = 'unauthenticated';
      state.userId = null;
      state.email = null;
    },
    /** The sample person of demo mode signs in; no screen is up yet. */
    demoStarted(state) {
      state.status = 'restoring';
      state.userId = DEMO_USER_ID;
      state.email = null;
    },
    demoOpened(state) {
      if (state.userId === DEMO_USER_ID) state.status = 'ready';
    },
    /** Leaving the demo: nobody, until restoreSession finds the real account. */
    sessionSwitching(state) {
      state.status = 'restoring';
      state.userId = null;
    },
    onboardingCompletedLocally(state) {
      state.status = 'ready';
      if (state.userId) rememberOnboardingCompleted(state.userId);
    },
    clearAuthError(state) {
      state.error = null;
    },
    setPendingInviteCode(state, action: PayloadAction<string | null>) {
      state.pendingInviteCode = action.payload;
    },
    /** Supabase fired PASSWORD_RECOVERY (link opened on this device). */
    passwordRecoveryDetected(state) {
      if (state.recovery !== 'checking') state.recovery = 'ready';
    },
  },
  extraReducers: (builder) => {
    const applyAuth = (
      state: AuthState,
      action: PayloadAction<{
        userId: string;
        email: string | null;
        onboardingCompleted: boolean | null;
      } | null>,
    ) => {
      if (action.payload) {
        state.userId = action.payload.userId;
        state.email = action.payload.email;
        const done = action.payload.onboardingCompleted;
        state.status = done === null
          ? 'profileUnavailable'
          : done
            ? 'ready'
            : 'needsOnboarding';
      } else {
        state.status = 'unauthenticated';
      }
    };

    builder
      .addCase(startPasswordRecovery.pending, (state) => {
        state.recovery = 'checking';
      })
      .addCase(startPasswordRecovery.fulfilled, (state, action) => {
        state.recovery = action.payload ? 'ready' : 'invalid';
      })
      .addCase(startPasswordRecovery.rejected, (state) => {
        state.recovery = 'invalid';
      })
      .addCase(leavePasswordRecovery.fulfilled, (state, action) => {
        state.recovery = 'none';
        if (!action.payload) return;
        state.status = 'unauthenticated';
        state.userId = null;
        state.email = null;
      })
      .addCase(restoreSession.fulfilled, applyAuth)
      .addCase(restoreSession.rejected, (state) => {
        state.status = 'unauthenticated';
      })
      .addCase(login.pending, (state) => {
        state.busy = true;
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.busy = false;
        applyAuth(state, action);
      })
      .addCase(login.rejected, (state, action) => {
        state.busy = false;
        state.error = action.payload ?? i18n.t('authErrors.signInFailed');
      })
      .addCase(register.pending, (state) => {
        state.busy = true;
        state.error = null;
      })
      .addCase(register.fulfilled, (state) => {
        state.busy = false;
      })
      .addCase(register.rejected, (state, action) => {
        state.busy = false;
        state.error = action.payload ?? i18n.t('authErrors.registerFailed');
      })
      .addCase(logout.rejected, (state) => {
        state.status = 'unauthenticated';
        state.userId = null;
        state.email = null;
        state.busy = false;
      })
      .addCase(logout.fulfilled, (state) => {
        state.status = 'unauthenticated';
        state.userId = null;
        state.email = null;
        state.busy = false;
        state.error = null;
      });
  },
});

export const {
  sessionExpired,
  demoStarted,
  demoOpened,
  sessionSwitching,
  onboardingCompletedLocally,
  clearAuthError,
  setPendingInviteCode,
  passwordRecoveryDetected,
} = authSlice.actions;

export default authSlice.reducer;
