import * as React from 'react';
export interface TagProps {
  children?: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
}
export declare function Tag(props: TagProps): JSX.Element;
