Primary action button in four variants; use `primary` for the main CTA per view, `secondary`/`ghost` for lower-emphasis actions, `danger` for destructive ones.

```jsx
<Button variant="primary" size="md">Deploy</Button>
<Button variant="secondary" icon={<Icon/>}>Fork</Button>
```

Variants: `primary` (filled deep green), `secondary` (outlined), `ghost` (text-only), `danger` (red, destructive actions). Sizes: `sm`, `md`, `lg`. Pass `disabled` to dim to 45% opacity and block clicks.
