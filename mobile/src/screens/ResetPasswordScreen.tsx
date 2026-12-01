import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import AuthHeader from '../components/AuthHeader';
import Button from '../components/Button';
import Card from '../components/Card';
import { ArrowRightGlyph } from '../components/icons';
import Field from '../components/Field';
import PasswordStrengthMeter from '../components/PasswordStrengthMeter';
import Screen from '../components/Screen';
import Txt from '../components/Txt';
import { passwordRulesMet } from '../lib/password';
import type { AuthStackParamList } from '../navigation/types';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  leavePasswordRecovery,
  updatePassword,
} from '../store/slices/authSlice';
import { colors, spacing } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

type Props = NativeStackScreenProps<AuthStackParamList, 'ResetPassword'>;

type DoneState = 'form' | 'done';

/** How long the success message shows before going back to Login. */
const DONE_PAUSE_MS = 2500;

// The link itself is read in RootNavigator (startPasswordRecovery), before
// any screen draws, so the recovery session never lands the user on Login.
export function ResetPasswordScreen({ navigation }: Props) {
  const { t } = useTranslation();
  useTheme();
  const dispatch = useAppDispatch();
  const { busy } = useAppSelector((state) => state.auth);
  const recovery = useAppSelector((state) => state.auth.recovery);
  // Opened without a reset link (recovery 'none'): nothing to reset.
  const linkState = recovery === 'checking' ? 'checking' : recovery === 'ready' ? 'ready' : 'invalid';
  const [doneState, setDoneState] = useState<DoneState>('form');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const leave = (to: 'Login' | 'ForgotPassword') => {
    if (recovery !== 'none') dispatch(leavePasswordRecovery());
    navigation.navigate(to);
  };

  // Success: show the message, then end the recovery session and go to
  // Login, where the user signs in with the new password.
  useEffect(() => {
    if (doneState !== 'done') return undefined;
    const timer = setTimeout(() => leave('Login'), DONE_PAUSE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneState]);

  const submit = async () => {
    setError(null);
    setTouched(true);
    if (!passwordRulesMet(password)) return;
    if (password !== confirm) {
      setError(t('resetPassword.theTwoPasswordsDo'));
      return;
    }
    const result = await dispatch(updatePassword({ password }));
    if (updatePassword.fulfilled.match(result)) {
      setDoneState('done');
    } else {
      setError(result.payload ?? t('resetPassword.couldNotUpdateThe'));
    }
  };

  return (
    <Screen scroll keyboardAvoiding>
      <AuthHeader
        title={t('resetPassword.setANewPassword')}
        subtitle={
          linkState === 'checking'
            ? t('resetPassword.checkingLink')
            : linkState === 'invalid'
            ? t('resetPassword.thisResetLinkIs')
            : doneState === 'done'
              ? t('resetPassword.yourPasswordWasUpdated')
              : t('resetPassword.chooseAStrongPassword')
        }
      />

      {linkState === 'ready' && doneState === 'form' ? (
        <Card style={styles.form}>
          <Field
            label={t('resetPassword.newPassword')}
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              setTouched(true);
            }}
            secureTextEntry
            autoCapitalize="none"
            placeholder={t('resetPassword.newPassword')}
          />
          <PasswordStrengthMeter password={password} />
          <Field
            label={t('resetPassword.confirmPassword')}
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
            autoCapitalize="none"
            placeholder={t('resetPassword.repeatTheNewPassword')}
            error={
              touched && confirm.length > 0 && password !== confirm
                ? t('resetPassword.passwordsDoNotMatch')
                : null
            }
          />
          {touched && !passwordRulesMet(password) ? (
            <Txt variant="caption" color={colors.danger} style={styles.formError}>
              {t('resetPassword.yourPasswordDoesNot')}
            </Txt>
          ) : null}
          {error ? (
            <Txt variant="caption" color={colors.danger} style={styles.formError}>
              {error}
            </Txt>
          ) : null}
          <Button
            title={t('resetPassword.updatePassword')}
            winTitle={t('resetPassword.lockedIn')}
            icon={ArrowRightGlyph}
            onPress={submit}
            loading={busy}
          />
        </Card>
      ) : null}

      {linkState === 'invalid' ? (
        <Button
          title={t('resetPassword.requestANewLink')}
          onPress={() => leave('ForgotPassword')}
        />
      ) : null}
      {doneState === 'done' ? (
        <Button title={t('resetPassword.backToSignIn')} onPress={() => leave('Login')} />
      ) : null}
      {doneState === 'form' && linkState !== 'invalid' ? (
        <Button
          title={t('resetPassword.backToSignIn')}
          variant="ghost"
          onPress={() => leave('Login')}
          style={styles.backButton}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { marginBottom: spacing.sm },
  formError: { marginBottom: spacing.md },
  backButton: { marginTop: spacing.sm },
});

export default ResetPasswordScreen;
