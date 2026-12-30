// Avisos no canal da equipe por webhook (Slack ou Discord). Nada de visitantes.
const EVENTS = {
  'content.page.published': ['onPublished', 'foi publicada'],
  'content.page.submitted': ['onSubmitted', 'foi enviada para revisão'],
  'content.page.scheduled': ['onScheduled', 'teve a publicação agendada'],
};
const site = (process.env.SITE_PUBLIC_URL ?? '').replace(/\/$/, '');
/** O título é livre: sem isto ele poderia chamar o canal inteiro ou forjar um link. */
const escaped = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function send({ settings, tools }, text) {
  const body =
    settings.service === 'DISCORD'
      ? { content: text, allowed_mentions: { parse: [] } }
      : { text: escaped(text) };
  let response;
  try {
    response = await fetch(settings.webhookUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // o endereço do webhook é um segredo: não vai para o log nem para a mensagem
    tools.fail('O serviço de mensagens não respondeu');
  }
  if (!response.ok) tools.fail(`O serviço de mensagens recusou (${response.status})`);
}

export default {
  // se falhar, o erro volta ao core, que tenta de novo
  async event(call) {
    const { type, data } = call.event;
    const [setting, what] = EVENTS[type] ?? [];
    if (!setting || call.settings[setting] === false) return;
    const link = data.path && !data.path.includes(':') ? ` ${site}${data.path}` : '';
    await send(
      call,
      `A página “${data.title || data.path || 'sem título'}” ${what}.${link}`,
    );
  },
  actions: {
    async 'send-test'(call) {
      await send(call, 'Teste do CMS: os avisos deste canal estão funcionando.');
      return { message: 'Mensagem enviada. Confira o canal.' };
    },
  },
};
