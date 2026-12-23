import {
  BookOpen,
  Box,
  Database,
  GraduationCap,
  Heading,
  Image,
  Layout,
  List,
  Megaphone,
  Menu,
  Puzzle,
  RectangleHorizontal,
  SquareDashed,
  Text,
  type LucideIcon,
} from 'lucide-react';
import type { BlockType } from '@/lib/api';

/**
 * Ícones que os tipos de bloco podem pedir pelo nome (campo `icon`); nome desconhecido
 * usa o da categoria.
 */
const ICONS: Record<string, LucideIcon> = {
  text: Text,
  image: Image,
  pointer: RectangleHorizontal,
  menu: Menu,
  'square-dashed': SquareDashed,
  puzzle: Puzzle,
  megaphone: Megaphone,
  layout: Layout,
  'book-open': BookOpen,
  heading: Heading,
  list: List,
  'graduation-cap': GraduationCap,
};
const BY_CATEGORY: Record<string, LucideIcon> = {
  LAYOUT: Layout,
  CONTENT: Text,
  MEDIA: Image,
  DATA: Database,
  NAV: Menu,
};

export const blockIcon = (blockType?: BlockType): LucideIcon =>
  ICONS[blockType?.icon ?? ''] ?? BY_CATEGORY[blockType?.category ?? ''] ?? Box;
