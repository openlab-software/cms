import { useEffect, useRef, useState } from 'react';
import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import { callPlugin } from '@cms/plugin-sdk/ui';

function NewsletterConfirm({ ctx: context }: BlockRenderProps<unknown>) {
  const [message, setMessage] = useState('Confirmando sua inscrição…');
  const hasStarted = useRef(false);
  useEffect(() => {
    // o código vale uma vez só: a segunda chamada diria que o link expirou
    if (context.mode === 'canvas' || hasStarted.current) return;
    hasStarted.current = true;
    const token = new URLSearchParams(location.search).get('token') ?? '';
    callPlugin<{ message: string }>('cms.newsletter', 'confirm', { token }).then(
      (output) => setMessage(output.message),
      () => setMessage('Link inválido ou expirado'),
    );
  }, [context.mode]);
  return (
    <section className="cms-kit letter letter-reply">
      <h1 role="status">{message}</h1>
      <p>
        <a href="/">Voltar para o início</a>
      </p>
    </section>
  );
}

export default defineBlock({
  rendererKey: 'cms.newsletter/newsletter-confirm',
  component: NewsletterConfirm,
});
