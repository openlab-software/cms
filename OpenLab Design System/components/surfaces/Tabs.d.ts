import * as React from 'react';
export interface TabItem { label: string; content: React.ReactNode; }
export interface TabsProps {
  tabs: TabItem[];
  defaultIndex?: number;
}
export declare function Tabs(props: TabsProps): JSX.Element;
