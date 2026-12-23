import * as React from 'react';
export interface CardProps {
  children?: React.ReactNode;
  dark?: boolean;
  /** Left accent bar color, e.g. var(--accent) — matches the brand-values cards in the manual */
  accent?: string;
  style?: React.CSSProperties;
}
export declare function Card(props: CardProps): JSX.Element;
