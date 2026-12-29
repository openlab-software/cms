import { useId, useState, type FormEvent } from 'react';
import { BlockHead, textOf, type BlockProps } from './shared';

type State = 'idle' | 'sending' | 'done' | 'failed';

export function Newsletter({ id, props, ctx: context }: BlockProps) {
  const field = useId();
  const [state, setState] = useState<State>('idle');
  const consentText = textOf(props.consentText);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // no editor o formulário é só para olhar
    if (context?.mode === 'canvas') return;
    const form = new FormData(event.currentTarget);
    setState('sending');
    try {
      const response = await fetch('/api/newsletter/subscriptions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: form.get('email'),
          name: form.get('name') ?? '',
          locale: context?.locale ?? '',
          consent: { granted: true, purpose: 'newsletter' },
          sourcePageId: document.body.dataset.pageId ?? '',
          sourceBlockId: id,
        }),
      });
      setState(response.ok ? 'done' : 'failed');
    } catch {
      setState('failed');
    }
  };
  return (
    <div className="cms-block">
      <BlockHead props={props} />
      {state === 'done' ? (
        <p role="status">{textOf(props.successText)}</p>
      ) : (
        <form className="cms-form" onSubmit={(event) => void submit(event)}>
          {props.asksName === true && (
            <div>
              <label htmlFor={`${field}-name`}>Nome</label>
              <input id={`${field}-name`} name="name" autoComplete="name" />
            </div>
          )}
          <div>
            <label htmlFor={`${field}-email`}>E-mail</label>
            <input
              id={`${field}-email`}
              name="email"
              type="email"
              autoComplete="email"
              required
            />
          </div>
          <button type="submit" className="cms-button" disabled={state === 'sending'}>
            {state === 'sending' ? 'Enviando…' : textOf(props.buttonLabel) || 'Assinar'}
          </button>
          {/* sem o aceite explícito, a inscrição não pode ser guardada (LGPD) */}
          <label className="cms-consent">
            <input type="checkbox" name="consent" required />
            <span>{consentText || 'Aceito receber mensagens por e-mail.'}</span>
          </label>
          {state === 'failed' && (
            <p role="alert">
              Não foi possível assinar agora. Confira o e-mail e tente de novo.
            </p>
          )}
        </form>
      )}
    </div>
  );
}
