import * as React from 'react';
export interface BadgeProps {
  children?: React.ReactNode;
  tone?: 'neutral' | 'accent' | 'success' | 'danger';
}
export declare function Badge(props: BadgeProps): JSX.Element;
