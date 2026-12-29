import { AsyncLocalStorage } from 'node:async_hooks';

/** Pessoa logada, lida do token de acesso emitido pelo provedor de identidade. */
export interface SignedUser {
  /** Identificador permanente (`sub`): é ele que fica gravado em created_by e afins. */
  id: string;
  email: string;
  name: string;
}

/** O que acompanha uma chamada de um serviço para o outro. */
export interface CallContext {
  user?: SignedUser;
  /** Token de acesso da pessoa, repassado para o destino conferir por conta própria. */
  userToken?: string;
  /** Validade do token, em segundos (campo `exp`). */
  userTokenExpiresAt?: number;
  /** Site em que o papel da pessoa foi conferido. */
  siteId?: string;
  /** Serviço que fez a chamada (vazio no BFF). */
  caller?: string;
}

const storage = new AsyncLocalStorage<CallContext>();

export const runWithCall = <T>(context: CallContext, run: () => T): T =>
  storage.run(context, run);
export const currentCall = (): CallContext => storage.getStore() ?? {};
