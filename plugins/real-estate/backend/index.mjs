// Interessados nos imóveis.
export default {
  actions: {
    contact({ input, items, state, tools }) {
      const [property] = items;
      if (!property) tools.fail('Este imóvel não está mais no site');
      state.leads = [
        {
          id: tools.newId(),
          at: tools.localNow(),
          property: [property.reference, property.title].filter(Boolean).join(' · '),
          name: tools.text(input.name),
          email: tools.email(input.email),
          phone: tools.text(input.phone, 40),
          message: tools.text(input.message, 1000),
          isAnswered: false,
        },
        ...(state.leads ?? []),
      ];
      return { message: 'Recebemos seu contato. Um corretor vai falar com você.' };
    },
    'list-leads': ({ state }) => ({
      columns: ['Data', 'Imóvel', 'Nome', 'Telefone', 'E-mail', 'Mensagem', 'Atendido'],
      items: (state.leads ?? []).slice(0, 200).map((lead) => ({
        id: lead.id,
        Data: lead.at.replace('T', ' '),
        Imóvel: lead.property,
        Nome: lead.name,
        Telefone: lead.phone,
        'E-mail': lead.email,
        Mensagem: lead.message,
        Atendido: lead.isAnswered,
      })),
    }),
    'answer-lead'({ input, state, tools }) {
      const lead = state.leads?.find(({ id }) => id === input.id);
      if (!lead) tools.fail('Contato não encontrado');
      lead.isAnswered = true;
      return { message: `${lead.name}: atendido` };
    },
  },
};
