import * as React from 'react';
export interface RadioProps {
  label?: string;
  checked?: boolean;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  disabled?: boolean;
  name?: string;
}
export declare function Radio(props: RadioProps): JSX.Element;
