// Regras dos backends que envolvem dinheiro, vagas e horários: node --test
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tools } from './tools.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const load = (plugin) =>
  import(pathToFileURL(resolve(root, plugin, 'backend/index.mjs')).href);
const { default: booking } = await load('plugins/booking');
const { default: hotel } = await load('plugins/hotel');
const { default: loyalty } = await load('plugins/loyalty');
const { default: store } = await load('plugins/store');
const { problemsOf } = await load('plugins-remote/seo-checklist');

const person = { name: 'Ana', email: 'ana@exemplo.com', phone: '11999990000' };
const dayAhead = (days) => tools.localNow(days * 86_400_000).slice(0, 10);

test('hotel: a mesma noite não é vendida duas vezes, e a saída libera o quarto', () => {
  const state = {};
  const items = [{ id: 'q1', title: 'Suíte', price: 200, guests: 2, quantity: 1 }];
  const reserve = (checkIn, checkOut, guests = 2) =>
    hotel.actions.reserve({
      input: {
        ...person,
        guests,
        checkIn: dayAhead(checkIn),
        checkOut: dayAhead(checkOut),
      },
      items,
      settings: {},
      state,
      tools,
    });
  reserve(10, 12);
  assert.equal(state.reservations[0].total, 400);
  assert.throws(() => reserve(11, 13), /acabou de ser reservado/);
  assert.throws(() => reserve(9, 14), /acabou de ser reservado/);
  reserve(12, 13);
  reserve(8, 10);
  assert.throws(() => reserve(20, 21, 3), /até 2 pessoas/);
  assert.throws(() => reserve(21, 20), /depois da entrada/);
  assert.throws(() => reserve(-2, 1), /já passou/);
  const [first] = state.reservations.slice(-1);
  hotel.actions['cancel-reservation']({ input: { id: first.id }, state, tools });
  reserve(10, 12);
});

test('agendamento: horários do mesmo profissional não se cruzam', () => {
  const state = {};
  const days = Object.fromEntries(
    [0, 1, 2, 3, 4, 5, 6].map((day) => [`day${day}`, true]),
  );
  const settings = { ...days, opensAt: '09:00', closesAt: '12:00', noticeHours: 2 };
  const call = (service, input) => ({
    input: { ...person, date: dayAhead(5), ...input },
    items: [service],
    settings,
    state,
    tools,
  });
  const cut = { title: 'Corte', minutes: 60, professional: 'Bia' };
  const color = { title: 'Cor', minutes: 90, professional: ' bia ' };
  const nails = { title: 'Unhas', minutes: 60, professional: 'Léo' };
  const timesOf = (service, input) =>
    booking.actions['free-times'](call(service, input)).times;
  assert.deepEqual(timesOf(cut), ['09:00', '10:00', '11:00']);
  booking.actions.book(call(cut, { time: '10:00' }));
  assert.deepEqual(timesOf(cut), ['09:00', '11:00']);
  assert.deepEqual(timesOf(color), []);
  assert.deepEqual(timesOf(nails), ['09:00', '10:00', '11:00']);
  assert.throws(() => booking.actions.book(call(cut, { time: '10:00' })), /ocupado/);
  assert.throws(() => booking.actions.book(call(cut, { time: '09:07' })), /ocupado/);
  assert.deepEqual(timesOf(cut, { date: dayAhead(-1) }), []);
  assert.throws(() => timesOf(cut, { date: dayAhead(90) }), /Só agendamos até/);
});

test('loja: o total vem do catálogo, e produto fora do ar é recusado', () => {
  const state = {};
  const items = [
    { id: 'p1', title: 'Caneca', price: 19.9 },
    { id: 'p2', title: 'Camiseta', price: 50, isAvailable: false },
  ];
  const order = (lines, settings = {}) =>
    store.actions['place-order']({
      input: { ...person, address: 'Rua Um, 10', items: lines },
      items,
      settings,
      state,
      tools,
    });
  order(
    [
      { id: 'p1', quantity: 2, price: 0.01 },
      { id: 'p1', quantity: 1 },
    ],
    { deliveryFee: 10 },
  );
  assert.equal(state.orders[0].total, 69.7);
  assert.throws(() => order([{ id: 'p2', quantity: 1 }]), /não está disponível/);
  assert.throws(() => order([{ id: 'p3', quantity: 1 }]), /saiu da loja/);
  assert.throws(() => order([{ id: 'p1', quantity: 1 }], { minimumOrder: 30 }), /mínimo/);
  const { id } = state.orders[0];
  assert.throws(
    () => store.actions['ship-order']({ input: { id }, state, tools }),
    /está como “Novo”/,
  );
});

test('fidelidade: limite do cupom, pontos do valor pago e saldo nunca negativo', () => {
  const state = {};
  const run = (action, input) =>
    loyalty.actions[action]({
      input,
      state,
      settings: { pointsPerReal: 1, welcomePoints: 10 },
      tools,
    });
  run('join', person);
  assert.throws(() => run('join', person), /já está no clube/);
  const member = state.members[0].code;
  run('create-coupon', { code: 'dez', kind: 'PERCENT', amount: 10, maximumUses: 1 });
  assert.match(
    run('record-purchase', { amount: 100, member: member.toLowerCase(), coupon: 'DEZ' })
      .message,
    /90,00/,
  );
  assert.equal(state.members[0].points, 100);
  assert.throws(() => run('check-coupon', { code: 'DEZ', amount: 100 }), /já terminou/);
  assert.throws(() => run('redeem', { member, points: 101 }), /tem só 100/);
  assert.throws(() => run('redeem', { member, points: -5 }), /quantos pontos/);
  run('redeem', { member, points: 60 });
  assert.equal(state.members[0].points, 40);
  assert.throws(
    () => run('create-coupon', { code: 'TUDO', kind: 'PERCENT', amount: 101 }),
    /desconto/,
  );
});

test('SEO: aponta o que falta e aceita imagem decorativa', () => {
  const text = '<p>' + 'palavra '.repeat(120) + '</p>';
  const good =
    '<title>Sobre</title><meta name="description" content="Quem somos">' +
    `<main><h1>Sobre</h1><img src="a.png" alt="">${text}</main>`;
  assert.deepEqual(problemsOf(good), []);
  const problems = problemsOf('<h1>A</h1><h1>B</h1><img src="a.png">').join('; ');
  assert.match(problems, /Sem título/);
  assert.match(problems, /2 títulos principais/);
  assert.match(problems, /1 imagem/);
});
