// Pedidos da loja. O total sai do preço do catálogo (items), nunca do navegador.
const STATUS = {
  NEW: 'Novo',
  CONFIRMED: 'Confirmado',
  SHIPPED: 'Enviado',
  CANCELLED: 'Cancelado',
};
const NEXT = {
  CONFIRMED: ['NEW'],
  SHIPPED: ['CONFIRMED'],
  CANCELLED: ['NEW', 'CONFIRMED'],
};

function moveTo(status, { state, input, tools }) {
  const order = state.orders?.find(({ id }) => id === input.id);
  if (!order) tools.fail('Pedido não encontrado');
  if (!NEXT[status].includes(order.status))
    tools.fail(`O pedido está como “${STATUS[order.status]}”`);
  order.status = status;
  return { message: `Pedido ${order.id}: ${STATUS[status].toLowerCase()}` };
}

export default {
  actions: {
    'place-order'({ input, items, settings, state, tools }) {
      const quantities = new Map();
      for (const { id, quantity } of input.items)
        quantities.set(id, (quantities.get(id) ?? 0) + quantity);
      const lines = [...quantities].map(([id, quantity]) => {
        const product = items.find((item) => item.id === id);
        if (!product || product.isAvailable === false)
          tools.fail(
            product
              ? `“${product.title}” não está disponível agora`
              : 'Um dos produtos saiu da loja. Confira o carrinho.',
          );
        return { title: product.title, price: product.price, quantity };
      });
      const cents = lines.reduce(
        (sum, { price, quantity }) => sum + Math.round(price * 100) * quantity,
        0,
      );
      const minimum = Number(settings.minimumOrder) || 0;
      if (cents < Math.round(minimum * 100))
        tools.fail(`O pedido mínimo é de ${tools.money(minimum)}`);
      const total = (cents + Math.round((Number(settings.deliveryFee) || 0) * 100)) / 100;
      const id = tools.newCode();
      state.orders = [
        {
          id,
          status: 'NEW',
          at: tools.localNow(),
          lines,
          total,
          name: tools.text(input.name),
          email: tools.email(input.email),
          phone: tools.text(input.phone, 40),
          address: tools.text(input.address, 400),
          note: tools.text(input.note, 1000),
        },
        ...(state.orders ?? []),
      ];
      return {
        message:
          `Pedido ${id} recebido, no total de ${tools.money(total)}. ` +
          'A loja vai falar com você para confirmar.',
      };
    },
    'list-orders': ({ state, tools }) => ({
      columns: ['Pedido', 'Data', 'Situação', 'Itens', 'Total', 'Cliente', 'Entrega'],
      items: (state.orders ?? []).slice(0, 200).map((order) => ({
        id: order.id,
        Pedido: order.id,
        Data: order.at.replace('T', ' '),
        Situação: STATUS[order.status],
        Itens: order.lines
          .map(({ quantity, title }) => `${quantity}× ${title}`)
          .join(', '),
        Total: tools.money(order.total),
        Cliente: `${order.name}, ${order.phone}, ${order.email}`,
        Entrega:
          [order.address, order.note].filter(Boolean).join(' (') +
          (order.note ? ')' : ''),
      })),
    }),
    'confirm-order': (call) => moveTo('CONFIRMED', call),
    'ship-order': (call) => moveTo('SHIPPED', call),
    'cancel-order': (call) => moveTo('CANCELLED', call),
  },
};
