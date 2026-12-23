import * as React from 'react';
export interface IconButtonProps {
  icon: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'primary' | 'secondary' | 'ghost';
  disabled?: boolean;
  onClick?: () => void;
  'aria-label': string;
}
export declare function IconButton(props: IconButtonProps): JSX.Element;
