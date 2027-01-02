// Style for a TextInput in the app's language: Arabic starts on the right and
// needs the Arabic font. An input does not mirror by itself like other views.

import { useTranslation } from 'react-i18next';
import type { TextStyle } from 'react-native';
import { isRtlLanguage } from '../i18n/languages';
import { arabicFontFor } from '../theme/fonts';
import { fonts } from '../theme/tokens';

export function useInputText(): TextStyle {
  const { i18n } = useTranslation();
  return isRtlLanguage(i18n.language)
    ? { textAlign: 'right', fontFamily: arabicFontFor(fonts.body) }
    : { textAlign: 'left' };
}

export default useInputText;
