import React from 'react';
import type { ViewStyle } from 'react-native';
import GlassCard from './GlassCard';

export interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  padded?: boolean;
}

/** The app's standard panel. Same glass as the dashboard (see GlassCard). */
export function Card({ children, style, padded = true }: CardProps) {
  return (
    <GlassCard style={style} padded={padded}>
      {children}
    </GlassCard>
  );
}

export default Card;
