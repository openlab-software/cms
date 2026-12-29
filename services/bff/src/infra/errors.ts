import {
  ArgumentsHost,
  Catch,
  HttpException,
  Logger,
  type ExceptionFilter,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { GrpcStatus, IdentityUnavailable, isGrpcError } from '@cms/service-kit';

const HTTP: Record<number, [number, string]> = {
  [GrpcStatus.INVALID_ARGUMENT]: [400, 'Requisição inválida'],
  [GrpcStatus.NOT_FOUND]: [404, 'Não encontrado'],
  [GrpcStatus.ALREADY_EXISTS]: [409, 'Já existe'],
  [GrpcStatus.ABORTED]: [409, 'Conflito'],
  [GrpcStatus.FAILED_PRECONDITION]: [422, 'Não é possível concluir'],
  [GrpcStatus.UNIMPLEMENTED]: [501, 'Ainda não disponível'],
  [GrpcStatus.PERMISSION_DENIED]: [403, 'Sem permissão'],
  [GrpcStatus.UNAUTHENTICATED]: [502, 'Falha de autenticação entre serviços'],
  [GrpcStatus.UNAVAILABLE]: [503, 'Serviço indisponível'],
  [GrpcStatus.DEADLINE_EXCEEDED]: [504, 'Tempo esgotado'],
};

const TITLES: Record<number, string> = {
  400: 'Requisição inválida',
  401: 'Sessão encerrada',
  403: 'Sem permissão',
  404: 'Não encontrado',
  503: 'Serviço indisponível',
};

/** Erros em application/problem+json (RFC 9457), traduzindo status gRPC para HTTP. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly log = new Logger('BFF');
  catch(error: unknown, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    let status = 500,
      title = 'Erro interno',
      detail = 'Erro inesperado';
    if (isGrpcError(error)) {
      [status, title] = HTTP[error.code] ?? [502, 'Falha em serviço interno'];
      detail = error.details;
    } else if (error instanceof HttpException) {
      status = error.getStatus();
      title = TITLES[status] ?? error.name;
      detail = error.message;
    } else if (error instanceof IdentityUnavailable) {
      [status, title, detail] = [503, TITLES[503], error.message];
    } else {
      this.log.error((error as Error)?.stack ?? String(error));
    }
    if (status >= 500) this.log.warn(`${status} ${detail}`);
    void reply
      .status(status)
      .header('content-type', 'application/problem+json')
      .send({ type: 'about:blank', title, status, detail });
  }
}
