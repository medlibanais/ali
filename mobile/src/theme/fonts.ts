// Direct ttf references so Metro bundles only the weights the design
// system uses, instead of every weight shipped by the font packages.
// Inter carries titles, text and numbers, JetBrains Mono the small uppercase
// labels of the 'zine' themes. Cairo carries Arabic: none of the Latin faces
// have Arabic glyphs.

declare const require: (name: string) => unknown;

export const appFonts: Record<string, number> = {
  Inter_300Light: require('@expo-google-fonts/inter/Inter_300Light.ttf') as number,
  Inter_400Regular: require('@expo-google-fonts/inter/Inter_400Regular.ttf') as number,
  Inter_500Medium: require('@expo-google-fonts/inter/Inter_500Medium.ttf') as number,
  Inter_600SemiBold: require('@expo-google-fonts/inter/Inter_600SemiBold.ttf') as number,
  Inter_700Bold: require('@expo-google-fonts/inter/Inter_700Bold.ttf') as number,
  Inter_800ExtraBold: require('@expo-google-fonts/inter/Inter_800ExtraBold.ttf') as number,
  Cairo_400Regular: require('@expo-google-fonts/cairo/Cairo_400Regular.ttf') as number,
  Cairo_600SemiBold: require('@expo-google-fonts/cairo/Cairo_600SemiBold.ttf') as number,
  Cairo_700Bold: require('@expo-google-fonts/cairo/Cairo_700Bold.ttf') as number,
  JetBrainsMono_600SemiBold: require('@expo-google-fonts/jetbrains-mono/JetBrainsMono_600SemiBold.ttf') as number,
};

/** Arabic stand-in for each Latin face, matched by weight. */
const ARABIC_FACE: Record<string, string> = {
  Inter_300Light: 'Cairo_400Regular',
  Inter_400Regular: 'Cairo_400Regular',
  Inter_500Medium: 'Cairo_400Regular',
  Inter_600SemiBold: 'Cairo_600SemiBold',
  Inter_700Bold: 'Cairo_700Bold',
  Inter_800ExtraBold: 'Cairo_700Bold',
  JetBrainsMono_600SemiBold: 'Cairo_600SemiBold',
};

/**
 * `size` lets large Inter Medium (headlines, titles) become Cairo SemiBold,
 * whose strokes are the closer match; small Medium text stays Regular.
 */
export function arabicFontFor(family: string | undefined, size = 0): string {
  if (family === 'Inter_500Medium' && size >= 24) return 'Cairo_600SemiBold';
  return (family && ARABIC_FACE[family]) || 'Cairo_400Regular';
}
