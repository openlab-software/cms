interface FormSchema {
  properties?: Record<string, Record<string, unknown>>;
}

/**
 * Anota em `x-ui.order` a ordem em que os campos foram escritos no JSON Schema: a coluna
 * jsonb do
 * Postgres reordena as chaves, e o formulário do painel precisa da ordem de quem criou o
 * bloco.
 * Ordem já informada é mantida. Vale também para os campos dos itens de uma lista.
 */
export function withFieldOrder<Schema>(formSchema: Schema): Schema {
  const properties = (formSchema as FormSchema | undefined)?.properties;
  if (!properties) return formSchema;
  const ordered = Object.entries(properties).map(([key, property], i) => [
    key,
    {
      ...property,
      ...(property.items ? { items: withFieldOrder(property.items) } : {}),
      'x-ui': { order: i, ...(property['x-ui'] as object | undefined) },
    },
  ]);
  return { ...formSchema, properties: Object.fromEntries(ordered) };
}
