import { ArgumentsHost, Catch, HttpException, Logger, type ExceptionFilter } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { GrpcStatus, isGrpcError } from '@cms/service-kit';

const HTTP: Record<number, [number, string]> = {
  [GrpcStatus.INVALID_ARGUMENT]: [400, 'Requisição inválida'],
  [GrpcStatus.NOT_FOUND]: [404, 'Não encontrado'],
  [GrpcStatus.ALREADY_EXISTS]: [409, 'Já existe'],
  [GrpcStatus.ABORTED]: [409, 'Conflito'],
  [GrpcStatus.FAILED_PRECONDITION]: [422, 'Não é possível concluir'],
  [GrpcStatus.UNIMPLEMENTED]: [501, 'Ainda não disponível no MVP'],
  [GrpcStatus.UNAVAILABLE]: [503, 'Serviço indisponível'],
  [GrpcStatus.DEADLINE_EXCEEDED]: [504, 'Tempo esgotado'],
};

/** Erros em application/problem+json (RFC 9457), traduzindo status gRPC para HTTP. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly log = new Logger('BFF');
  catch(e: unknown, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    let status = 500, title = 'Erro interno', detail = 'Erro inesperado';
    if (isGrpcError(e)) {
      [status, title] = HTTP[e.code] ?? [502, 'Falha em serviço interno'];
      detail = e.details;
    } else if (e instanceof HttpException) {
      status = e.getStatus(); title = e.name; detail = e.message;
    } else {
      this.log.error((e as Error)?.stack ?? String(e));
    }
    if (status >= 500) this.log.warn(`${status} ${detail}`);
    void reply.status(status).header('content-type', 'application/problem+json').send({ type: 'about:blank', title, status, detail });
  }
}
