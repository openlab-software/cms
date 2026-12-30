import { useEffect, useState } from 'react';
import type { Item } from '@cms/plugin-sdk/ui';

/** O carrinho fica no navegador; o preço que vale é o que o servidor lê no catálogo. */
export interface CartLine {
  id: string;
  title: string;
  price: number;
  quantity: number;
}
const KEY = 'cms.store.cart';
const CHANGED = 'cms-store-cart';
const MAXIMUM = 99;

function readCart(): CartLine[] {
  try {
    const lines: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(lines) ? (lines as CartLine[]) : [];
  } catch {
    return [];
  }
}
export function saveCart(lines: CartLine[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    // navegador sem armazenamento: o carrinho vale até sair da página
  }
  window.dispatchEvent(new CustomEvent(CHANGED, { detail: lines }));
}
export function setQuantity(lines: CartLine[], id: string, quantity: number) {
  saveCart(
    lines
      .map((line) =>
        line.id === id ? { ...line, quantity: Math.min(MAXIMUM, quantity) } : line,
      )
      .filter((line) => line.quantity > 0),
  );
}
export function addToCart(lines: CartLine[], product: Item) {
  const line = lines.find(({ id }) => id === product.id);
  if (line) return setQuantity(lines, line.id, line.quantity + 1);
  const { id, title, price } = product;
  saveCart([...lines, { id, title: String(title), price: Number(price), quantity: 1 }]);
}

export function useCart() {
  const [lines, setLines] = useState<CartLine[]>([]);
  useEffect(() => {
    const follow = (event: Event) =>
      setLines(event instanceof CustomEvent ? (event.detail as CartLine[]) : readCart());
    setLines(readCart());
    window.addEventListener(CHANGED, follow);
    window.addEventListener('storage', follow);
    return () => {
      window.removeEventListener(CHANGED, follow);
      window.removeEventListener('storage', follow);
    };
  }, []);
  return lines;
}
export const totalOf = (lines: CartLine[]) =>
  lines.reduce((sum, { price, quantity }) => sum + price * quantity, 0);
