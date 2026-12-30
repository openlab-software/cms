// Agenda de serviços. Horários são os do relógio do local ('AAAA-MM-DD' e 'HH:MM').
const STEP = 15;
const toMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const toTime = (minutes) =>
  [Math.floor(minutes / 60), minutes % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');

/** Serviços sem profissional dividem a agenda do local. */
const agendaOf = (service) =>
  String(service.professional ?? '')
    .trim()
    .toLowerCase();

function freeTimes({ input, items, settings, state, tools }) {
  const [service] = items;
  if (!service) tools.fail('Este serviço não está mais disponível');
  const { date } = input;
  const day = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(day.getTime()) || !day.toISOString().startsWith(date))
    tools.fail('Confira o dia');
  const lastDay = tools
    .localNow((Number(settings.daysAhead) || 60) * 86_400_000)
    .slice(0, 10);
  if (date > lastDay) tools.fail(`Só agendamos até ${tools.day(lastDay)}`);
  if (!settings[`day${day.getUTCDay()}`]) return [];
  const earliest = tools.localNow((Number(settings.noticeHours) || 0) * 3_600_000);
  const taken = (state.bookings ?? []).filter(
    (booking) =>
      !booking.isCancelled &&
      booking.date === date &&
      booking.agenda === agendaOf(service),
  );
  const closes = toMinutes(settings.closesAt);
  const times = [];
  for (
    let start = toMinutes(settings.opensAt);
    start + service.minutes <= closes;
    start += Math.max(STEP, service.minutes)
  ) {
    const end = start + service.minutes;
    const isFree = taken.every(
      (booking) => end <= booking.start || start >= booking.start + booking.minutes,
    );
    if (isFree && `${date}T${toTime(start)}` >= earliest) times.push(toTime(start));
  }
  return times;
}

export default {
  actions: {
    'free-times': (call) => ({ times: freeTimes(call) }),
    book(call) {
      const { input, items, state, tools } = call;
      if (!freeTimes(call).includes(input.time))
        tools.fail('Este horário acabou de ser ocupado. Escolha outro.');
      const [service] = items;
      const id = tools.newCode();
      state.bookings = [
        ...(state.bookings ?? []),
        {
          id,
          agenda: agendaOf(service),
          professional: service.professional ?? '',
          service: service.title,
          minutes: service.minutes,
          date: input.date,
          start: toMinutes(input.time),
          name: tools.text(input.name),
          email: tools.email(input.email),
          phone: tools.text(input.phone, 40),
        },
      ];
      return {
        message:
          `Agendado: ${service.title} em ${tools.day(input.date)}, às ${input.time}. ` +
          `Código ${id}.`,
      };
    },
    'list-bookings': ({ state, tools }) => ({
      columns: ['Dia', 'Horário', 'Serviço', 'Profissional', 'Cliente'],
      items: (state.bookings ?? [])
        .filter((item) => !item.isCancelled && item.date >= tools.localNow().slice(0, 10))
        .sort(
          (left, right) =>
            left.date.localeCompare(right.date) || left.start - right.start,
        )
        .slice(0, 200)
        .map((item) => ({
          id: item.id,
          Dia: tools.day(item.date),
          Horário: `${toTime(item.start)} às ${toTime(item.start + item.minutes)}`,
          Serviço: item.service,
          Profissional: item.professional,
          Cliente: `${item.name}, ${item.phone}, ${item.email}`,
        })),
    }),
    'cancel-booking'({ input, state, tools }) {
      const booking = state.bookings?.find(({ id }) => id === input.id);
      if (!booking) tools.fail('Agendamento não encontrado');
      booking.isCancelled = true;
      return { message: 'Agendamento cancelado; o horário está livre de novo' };
    },
  },
};
