import * as React from 'react';
export interface ToastProps {
  message: string;
  tone?: 'info' | 'success' | 'error';
  onClose?: () => void;
}
export declare function Toast(props: ToastProps): JSX.Element;
