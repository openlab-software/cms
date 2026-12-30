// Reservas do hotel. O host atende uma chamada por vez para cada instalação: entre
// conferir a vaga e guardar a reserva, ninguém passa na frente.
const DAY = 86_400_000;
const STATUS = { NEW: 'A confirmar', CONFIRMED: 'Confirmada', CANCELLED: 'Cancelada' };

function stayOf({ input, items, settings, tools }) {
  const [room] = items;
  if (!room) tools.fail('Este quarto não está mais disponível no site');
  const { checkIn, checkOut } = input;
  const isRealDay = (day) => {
    const date = new Date(`${day}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day);
  };
  if (!isRealDay(checkIn) || !isRealDay(checkOut)) tools.fail('Confira as datas');
  if (checkIn < tools.localNow().slice(0, 10)) tools.fail('A entrada já passou');
  const nights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / DAY);
  if (nights < 1) tools.fail('A saída precisa ser depois da entrada');
  const maximum = Number(settings.maximumNights) || 30;
  if (nights > maximum) tools.fail(`O máximo é de ${maximum} noites`);
  return { room, checkIn, checkOut, nights, total: nights * room.price };
}

/** Quartos livres na noite mais cheia do período. */
function freeRooms(state, { room, checkIn, nights }) {
  const booked = (state.reservations ?? []).filter(
    (reservation) => reservation.roomId === room.id && reservation.status !== 'CANCELLED',
  );
  const perNight = Array.from({ length: nights }, (_, index) => {
    const night = new Date(Date.parse(checkIn) + index * DAY).toISOString().slice(0, 10);
    // a saída libera o quarto na própria data
    return booked.filter((item) => item.checkIn <= night && night < item.checkOut).length;
  });
  return room.quantity - Math.max(...perNight);
}

const find = ({ state, input, tools }) =>
  state.reservations?.find(({ id }) => id === input.id) ??
  tools.fail('Reserva não encontrada');

export default {
  actions: {
    availability(call) {
      const stay = stayOf(call);
      const { tools } = call;
      if (freeRooms(call.state, stay) < 1)
        tools.fail('Não há quarto livre em todas as noites desse período');
      const nights = `${stay.nights} ${stay.nights === 1 ? 'noite' : 'noites'}`;
      return {
        message: `Há vaga: ${nights} por ${tools.money(stay.total)}.`,
        total: stay.total,
      };
    },
    reserve(call) {
      const { input, state, tools } = call;
      const stay = stayOf(call);
      if (input.guests > stay.room.guests)
        tools.fail(`Este quarto acomoda até ${stay.room.guests} pessoas`);
      if (freeRooms(state, stay) < 1)
        tools.fail('O último quarto desse período acabou de ser reservado');
      const id = tools.newCode();
      state.reservations = [
        {
          id,
          status: 'NEW',
          roomId: stay.room.id,
          room: stay.room.title,
          checkIn: stay.checkIn,
          checkOut: stay.checkOut,
          total: stay.total,
          guests: input.guests,
          name: tools.text(input.name),
          email: tools.email(input.email),
          phone: tools.text(input.phone, 40),
        },
        ...(state.reservations ?? []),
      ];
      return {
        message:
          `Pedido de reserva ${id} recebido: ${tools.day(stay.checkIn)} a ` +
          `${tools.day(stay.checkOut)}, ${tools.money(stay.total)}. ` +
          'O quarto está guardado para você até a confirmação.',
      };
    },
    'list-reservations': ({ state, tools }) => ({
      columns: [
        'Reserva',
        'Quarto',
        'Entrada',
        'Saída',
        'Pessoas',
        'Total',
        'Situação',
        'Hóspede',
      ],
      items: (state.reservations ?? []).slice(0, 200).map((item) => ({
        id: item.id,
        Reserva: item.id,
        Quarto: item.room,
        Entrada: tools.day(item.checkIn),
        Saída: tools.day(item.checkOut),
        Pessoas: item.guests,
        Total: tools.money(item.total),
        Situação: STATUS[item.status],
        Hóspede: `${item.name}, ${item.phone}, ${item.email}`,
      })),
    }),
    'confirm-reservation'(call) {
      const reservation = find(call);
      if (reservation.status !== 'NEW')
        call.tools.fail(`A reserva está ${STATUS[reservation.status].toLowerCase()}`);
      reservation.status = 'CONFIRMED';
      return { message: `Reserva ${reservation.id} confirmada` };
    },
    'cancel-reservation'(call) {
      const reservation = find(call);
      reservation.status = 'CANCELLED';
      return { message: `Reserva ${reservation.id} cancelada` };
    },
  },
};
