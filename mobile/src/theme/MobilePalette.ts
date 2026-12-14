import { createContext, useContext } from 'react';
import { getMobileThemeColors } from './designTokens';

export const MobilePaletteContext = createContext<ReturnType<typeof getMobileThemeColors> | null>(null);

export function useMobilePalette(dark: boolean) {
  return useContext(MobilePaletteContext) ?? getMobileThemeColors(dark);
}
