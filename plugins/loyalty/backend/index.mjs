// Cupons e clube de pontos. Só a equipe soma ou gasta pontos; o site apenas consulta.
const normalized = (code) =>
  String(code ?? '')
    .trim()
    .toUpperCase();

const memberOf = ({ state, tools }, code) =>
  state.members?.find((member) => member.code === normalized(code)) ??
  tools.fail('Código do clube não encontrado');

/** Desconto em centavos, ou a recusa com o motivo. */
function discountOf({ state, tools }, code, cents) {
  const coupon = state.coupons?.find((item) => item.code === normalized(code));
  const isOver =
    !coupon ||
    coupon.isDisabled ||
    (coupon.expiresAt && Date.parse(coupon.expiresAt) < Date.now()) ||
    (coupon.maximumUses && coupon.uses >= coupon.maximumUses);
  if (isOver) tools.fail('Este cupom não existe ou já terminou');
  if (cents < Math.round((coupon.minimum ?? 0) * 100))
    tools.fail(`Este cupom vale para compras a partir de ${tools.money(coupon.minimum)}`);
  const discount =
    coupon.kind === 'PERCENT'
      ? Math.round((cents * coupon.amount) / 100)
      : Math.round(coupon.amount * 100);
  return { coupon, discount: Math.min(discount, cents) };
}

export default {
  actions: {
    join({ input, state, settings, tools }) {
      const email = tools.email(input.email);
      state.members ??= [];
      if (state.members.some((member) => member.email === email))
        tools.fail('Este e-mail já está no clube. Se perdeu o código, peça na loja.');
      const member = {
        code: tools.newCode(8),
        name: tools.text(input.name),
        email,
        points: Number(settings.welcomePoints) || 0,
        since: tools.localNow().slice(0, 10),
      };
      state.members.unshift(member);
      return {
        message:
          `Bem-vindo ao clube! Seu código é ${member.code}: guarde e informe nas ` +
          `compras. Você já tem ${member.points} pontos.`,
      };
    },
    balance(call) {
      const { points } = memberOf(call, call.input.code);
      return { message: `Você tem ${points} pontos.` };
    },
    'check-coupon'(call) {
      const { input, tools } = call;
      const cents = Math.round(input.amount * 100);
      const { discount } = discountOf(call, input.code, cents);
      return {
        message:
          `Cupom válido: ${tools.money(discount / 100)} de desconto. ` +
          `A compra sai por ${tools.money((cents - discount) / 100)}.`,
      };
    },
    'record-purchase'(call) {
      const { input, settings, tools } = call;
      const cents = Math.round(Number(input.amount) * 100);
      if (!(cents > 0)) tools.fail('Informe o valor da compra');
      const member = input.member ? memberOf(call, input.member) : null;
      const applied = input.coupon ? discountOf(call, input.coupon, cents) : null;
      const paid = cents - (applied?.discount ?? 0);
      if (applied) applied.coupon.uses += 1;
      const points = member
        ? Math.floor((paid / 100) * (Number(settings.pointsPerReal) || 0))
        : 0;
      if (member) member.points += points;
      return {
        message:
          `Cobrar ${tools.money(paid / 100)}.` +
          (member
            ? ` ${member.name} ganhou ${points} e tem ${member.points} pontos.`
            : ''),
      };
    },
    redeem(call) {
      const { input, tools } = call;
      const member = memberOf(call, input.member);
      const points = Math.floor(Number(input.points));
      if (!(points > 0)) tools.fail('Informe quantos pontos trocar');
      if (member.points < points)
        tools.fail(`${member.name} tem só ${member.points} pontos`);
      member.points -= points;
      const reward = tools.text(input.reward) || 'recompensa';
      return {
        message: `Entregue: ${reward}. ${member.name} ficou com ${member.points} pontos.`,
      };
    },
    'create-coupon'({ input, state, tools }) {
      const code = normalized(input.code);
      const amount = Number(input.amount);
      if (!/^[A-Z0-9-]{3,40}$/.test(code))
        tools.fail('Use de 3 a 40 letras, números ou hífen no código');
      if (!(amount > 0) || (input.kind !== 'VALUE' && amount > 100))
        tools.fail('Confira o valor do desconto');
      state.coupons ??= [];
      if (state.coupons.some((coupon) => coupon.code === code))
        tools.fail(`O cupom ${code} já existe`);
      state.coupons.unshift({
        id: tools.newId(),
        code,
        kind: input.kind === 'VALUE' ? 'VALUE' : 'PERCENT',
        amount,
        minimum: Number(input.minimum) || 0,
        maximumUses: Number(input.maximumUses) || null,
        expiresAt: input.expiresAt || null,
        uses: 0,
      });
      return { message: `Cupom ${code} criado` };
    },
    'disable-coupon'({ input, state, tools }) {
      const coupon = state.coupons?.find(({ id }) => id === input.id);
      if (!coupon) tools.fail('Cupom não encontrado');
      coupon.isDisabled = true;
      return { message: `Cupom ${coupon.code} encerrado` };
    },
    'list-coupons': ({ state, tools }) => ({
      columns: ['Cupom', 'Desconto', 'Compra mínima', 'Usos', 'Vale até', 'Situação'],
      items: (state.coupons ?? []).map((coupon) => ({
        id: coupon.id,
        Cupom: coupon.code,
        Desconto:
          coupon.kind === 'PERCENT' ? `${coupon.amount}%` : tools.money(coupon.amount),
        'Compra mínima': coupon.minimum ? tools.money(coupon.minimum) : '',
        Usos: `${coupon.uses}${coupon.maximumUses ? ` de ${coupon.maximumUses}` : ''}`,
        'Vale até': coupon.expiresAt ? tools.day(coupon.expiresAt.slice(0, 10)) : '',
        Situação: coupon.isDisabled ? 'Encerrado' : 'Ativo',
      })),
    }),
    'list-members': ({ state, tools }) => ({
      columns: ['Código', 'Nome', 'E-mail', 'Pontos', 'Desde'],
      items: (state.members ?? []).slice(0, 500).map((member) => ({
        id: member.code,
        Código: member.code,
        Nome: member.name,
        'E-mail': member.email,
        Pontos: member.points,
        Desde: tools.day(member.since),
      })),
    }),
  },
};
