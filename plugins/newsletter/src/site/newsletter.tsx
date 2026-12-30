import { useState } from 'react';
import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import { PluginForm, type FormField } from '@cms/plugin-sdk/ui';

interface Props {
  title?: string;
  text?: string;
  asksName?: boolean;
  buttonLabel?: string;
  consentText?: string;
  successText?: string;
}
const NAME: FormField = { name: 'name', label: 'Nome', autoComplete: 'name' };
const EMAIL: FormField = {
  name: 'email',
  label: 'E-mail',
  type: 'email',
  isRequired: true,
  autoComplete: 'email',
};

function Newsletter({ props, ctx: context }: BlockRenderProps<Props>) {
  const [message, setMessage] = useState('');
  const consentText = props.consentText || 'Aceito receber mensagens por e-mail.';
  return (
    <section className="cms-kit letter">
      <header>
        {props.title && <h2>{props.title}</h2>}
        {props.text && <p>{props.text}</p>}
      </header>
      {message ? (
        <p role="status" className="cms-kit-done">
          {message}
        </p>
      ) : (
        <PluginForm
          pluginId="cms.newsletter"
          action="subscribe"
          context={context}
          fields={props.asksName ? [NAME, EMAIL] : [EMAIL]}
          buttonLabel={props.buttonLabel || 'Assinar'}
          toInput={({ name = '', email }) => ({
            name,
            email,
            locale: context.locale,
            // o campo é obrigatório: sem marcar, o navegador não envia
            consent: true,
            consentText,
          })}
          onDone={(output: { message?: string }) =>
            setMessage(props.successText || (output.message ?? ''))
          }
        >
          {/* sem o aceite explícito, a inscrição não pode ser guardada (LGPD) */}
          <label className="cms-consent">
            <input type="checkbox" name="consent" required />
            <span>{consentText}</span>
          </label>
        </PluginForm>
      )}
    </section>
  );
}

export default defineBlock<Props>({
  rendererKey: 'cms.newsletter/newsletter',
  component: Newsletter,
});
