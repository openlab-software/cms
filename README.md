# OpenLab CMS

CMS modular para sites dinâmicos (de institucionais a lojas). Este repositório é o **MVP executável**: backend em
microsserviços NestJS falando gRPC, BFF REST, site em Astro, painel em React/Vite, sistema de plugins com loja e
um plugin de exemplo (**Cursos**) que lê uma API externa. A interface usa o [OpenLab UI](https://github.com/openlab-software/ui).

> **Atenção — MVP sem autenticação.** Não há login nem controle de acesso. Rode só na sua máquina ou numa rede
> interna. O `docker-compose.yml` publica o admin (8081) e o BFF (8080) apenas em `127.0.0.1` por esse motivo.

## Subir tudo do zero

Pré-requisito: Docker com Compose v2 (Docker Desktop ou Docker Engine recente). Nada mais precisa estar instalado.

```bash
cp .env.example .env          # opcional: o compose tem valores padrão para tudo
docker compose up -d --build  # primeira vez: alguns minutos (build das imagens)
docker compose ps             # aguarde todos ficarem "healthy"
```

| O quê | Endereço |
|---|---|
| Site | http://localhost:4321 |
| Admin | http://localhost:8081 |
| BFF (REST) | http://localhost:8080 — contrato em `packages/contracts/openapi/bff.openapi.yaml` |
| API de cursos de exemplo | http://localhost:4010/courses |
| Registro de plugins de exemplo | http://localhost:8090/index.json |
| Console do MinIO | http://localhost:9001 (minioadmin / minioadmin) |

Na primeira subida, o content-service cria o site, o idioma pt-BR, os blocos do core e a página inicial publicada.

### Ver o fluxo completo em 2 minutos

1. Abra o **Admin → Loja de plugins → Cursos (API externa) → Ver e instalar**.
2. Em *URL base da API de cursos* informe `http://mock-courses-api:4010` (a API de exemplo, vista de dentro da rede do
   Docker). Para a API real, use a URL dela e, se houver, a chave.
3. Aceite as permissões e clique em **Instalar**. O plugin cria a conexão, o mapeamento, a coleção *Cursos*, duas
   fontes de dados, os blocos *Lista de cursos* e *Detalhe do curso* e publica as páginas `/cursos` e `/cursos/:slug`.
4. Abra http://localhost:4321/cursos e clique num curso.
5. No **Admin → Páginas → /cursos**, o editor visual abre: crie um rascunho, arraste blocos da paleta para o canvas,
   ajuste o layout por tamanho de tela (Celular/Tablet/Desktop) e publique.
6. **Loja de plugins → Mural de novidades** (vem do registro remoto, com backend próprio): instale com o endereço
   sugerido `plugin-updates:50070`. Em *Plugins instalados*, use **Publicar aviso**; arraste o bloco *Mural de
   novidades* para uma página e publique. Cada página publicada passa a aparecer no mural (evento do Kafka).
7. **Revisões → Regras de aprovação**: marque “Exigir aprovação” para páginas. A partir daí uma página só é publicada
   ou agendada depois de aprovada. Troque “Seu nome (auditoria)” para simular outra pessoa aprovando.
8. **Fragmentos**: edite o cabeçalho e o rodapé do site no mesmo editor. **Redirects**: crie redirects e teste URLs;
   ao mudar o endereço de uma página publicada, um 301 é criado sozinho.

Se a instalação de um plugin falhar num passo, tudo o que já tinha sido criado é desfeito (veja *Plugins instalados → registro*).

### Publicar as imagens

O compose nomeia as imagens como `cms/<serviço>:${CMS_VERSION}`. Para enviar a um registro:

```bash
CMS_VERSION=0.1.0 docker compose build
for s in content-service catalog-service media-service engagement-service analytics-service \
         integration-service plugin-service delivery-service bff site admin; do
  docker tag cms/$s:0.1.0 registry.exemplo.com/cms/$s:0.1.0 && docker push registry.exemplo.com/cms/$s:0.1.0
done
```

### Parar e limpar

```bash
docker compose down        # mantém os dados (volumes)
docker compose down -v     # apaga banco, Kafka e arquivos: recomeça do zero
```

## Arquitetura

```
navegador ──► site (Astro SSR) ──┐
navegador ──► admin (nginx) ─────┤ REST/JSON
                                 ▼
                         bff (NestJS, :8080)
                                 │ gRPC
   ┌──────────┬──────────┬───────┼───────────┬─────────────┬──────────┬──────────┐
content   catalog    media   engagement  analytics  integration   plugin   delivery
(páginas, (coleções, (arquivos (newsletter) (eventos)  (conectores,  (loja e   (monta a
versões,  fontes de  no S3)                            mapeamentos) ciclo de  página)
blocos)   dados)                                                    vida)
   └───────── Postgres (1 banco, 1 schema por serviço) · Redis (cache) · Kafka (eventos da outbox) · MinIO (S3)
```

- **Contratos**: gRPC entre serviços (`packages/contracts/proto`, `buf lint` STANDARD); REST + OpenAPI 3.1 só no BFF.
- **Dados**: Drizzle ORM, um schema por serviço, migrações aplicadas no boot de cada serviço.
- **Eventos**: cada serviço grava na sua `outbox_event` na mesma transação; um publicador por polling envia ao Kafka
  (`cms.<schema>.events`). Sem Kafka, os serviços continuam funcionando e os eventos ficam na outbox.
- **Versionamento único** para conteúdo publicável (rascunho → publicada → substituída; uma aberta e uma publicada).
- **Tradução**: árvore de blocos única por versão + traduções por bloco (`block_translation`).
- **CSS de layout**: gerado na publicação por `@cms/layout-engine` e guardado no snapshot; o site só o insere.
  O canvas do editor usa o mesmo pacote com `@container` no lugar de `@media` para simular os tamanhos de tela.
- **Fluxo editorial**: rascunho → revisão → aprovada → agendada/publicada. O agendador roda em todas as réplicas do
  content-service (a cada 15 s) e usa `FOR UPDATE SKIP LOCKED`, então cada agendamento executa uma única vez.
- **Plugins com backend**: o core nunca executa código de plugin no próprio processo. O backend do plugin é um serviço
  à parte que implementa `cms.plugin.v1.PluginRuntimeService` (gRPC); o plugin-service confere a identidade dele
  (`Describe`), avisa o ciclo de vida, repassa ações do admin, entrega eventos do Kafka e pede o HTML dos blocos,
  que é sanitizado antes de chegar ao site.

## Interface: OpenLab UI

- **Admin**: componentes de `@openlab-ui/react`, atrás de uma camada fina em `apps/admin/src/ui/components.tsx`. Telas novas usam
  essa camada, nunca CSS próprio para botão, campo, tabela ou diálogo.
- **Tokens**: `apps/admin/src/ui/theme.css.ts` só dá apelidos ao contrato de `@openlab-ui/core`; nenhuma cor é definida no admin.
- **Site**: o tema padrão (`apps/site/src/styles/theme.css.ts`) usa os valores do OpenLab UI. Plugins leem as variáveis `--cms-*`.
  Ao mudar um valor, mude também a cópia do canvas em `apps/admin/src/editor/editor.css.ts`.
- **Regras** (DESIGN.md do OpenLab UI): monocromático, raio 0, só Geist Mono, sem sombra em repouso; vermelho só para erro e destruição.

## O que está pronto e o que fica para depois

| Pronto | Depois |
|---|---|
| Editor visual: paleta, arrastar e soltar (@dnd-kit/react), canvas por tamanho de tela, inspetor, desfazer/refazer, salvamento automático | Edição de traduções no editor, seletor de mídia integrado, templates editáveis |
| Fluxo editorial: revisão, aprovação (com regras por tipo), pedir alterações, comentários por bloco, agendamento de publicação e de retirada, publicação emergencial com justificativa | Várias etapas de aprovação, notificações por e-mail, prévia por link |
| Fragmentos (cabeçalho, rodapé, trechos reutilizáveis) com o mesmo versionamento e posição por caminho | Menus como tipo próprio |
| Redirects exatos, por prefixo e por expressão regular, teste de URL, 301 automático ao mudar endereço | Importação em lote, relatório de 404 |
| Registro remoto de plugins (índice + sha256) e plugins com backend próprio (eventos, ações, blocos renderizados no servidor) | Assinatura de pacotes, upgrade de versão com migração, telas próprias de plugins no admin |
| Coleções, fontes de dados, conector REST com JSONata, mídia, newsletter, métricas | Autenticação (OIDC), papéis e permissões, auditoria por usuário |

Chamadas a operações ainda não implementadas retornam `501`/`UNIMPLEMENTED` com a mensagem “entra após o MVP”.

## Plugins

Um plugin é uma pasta em `plugins/` com `plugin.json` (validado por
`packages/plugin-sdk/plugin-manifest.schema.json`), arquivos de schema/mapeamento/template e, se tiver blocos,
componentes React em `src/site/` (e opcionalmente `src/site/styles.css`). O site gera as ilhas a partir dos manifestos
no build (`apps/site/scripts/gen-blocks.mjs`).

Para criar um novo plugin: copie `plugins/courses`, troque `id`, `contributes` e os componentes, rode
`docker compose up -d --build` e ele aparece na loja. Placeholders no manifesto: `{{settings.x}}` e `{{secrets.x}}`
(resolvidos na instalação) e `{{param.x}}` (resolvido a cada requisição pela fonte de dados).

### Plugins do registro remoto e com backend

O registro é um índice estático: `GET <PLUGIN_REGISTRY_URL>/index.json` →
`{ "schemaVersion": 1, "plugins": [{ "id", "version", "path", "files": { "<arquivo>": "<sha256>" } }] }`, com cada
arquivo em `<path>/<arquivo>`. O plugin-service baixa tudo, confere o sha256, valida o manifesto e guarda os arquivos no
banco. Uma versão publicada não pode mudar de conteúdo (publique uma versão nova). Plugins do registro não trazem
componentes React (eles precisariam entrar no build do site); os blocos deles usam `"renderer": "backend"`.

O backend implementa `cms.plugin.v1.PluginRuntimeService` em qualquer linguagem: `Describe` (devolve o manifesto),
`OnLifecycle` (INSTALL, CONFIGURE, ENABLE, DISABLE, UNINSTALL), `HandleEvent` (CloudEvent; entrega pelo menos uma
vez, deduplique pelo id) e `HandleAction` (ações do admin e `render-block`, que devolve `{ html }`). Exemplo completo em
`plugins-remote/updates/` (pacote + backend Node de ~200 linhas); para publicar outro, crie
`plugins-remote/<nome>/package/plugin.json` e ele aparece no índice.

A API de cursos real deve seguir `plugins/courses/docs/courses-api.openapi.yaml`; se o formato for diferente, ajuste
o mapeamento JSONata (`mappings/courses.inbound.json`) ou, após instalar, pela API `PUT /admin/v1/connections/{id}/mappings/courses`.

## Desenvolvimento com hot reload (Docker)

```bash
make dev        # interativo: sobe tudo, mostra as portas e abre um menu (logs, restart, rebuild)
make dev-logs   # sem menu: docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build --watch
make help       # todos os comandos (logs, restart, psql, lint, migrações...)
```

- Serviços NestJS: `services/<serviço>/src` é sincronizado no container; `tsc --watch` + `node --watch` reiniciam o serviço.
  Mudanças em `packages/` ou no `package-lock.json` reconstroem as imagens.
- Site: `astro dev` em http://localhost:4321. Admin: `vite` em http://localhost:5173 (no lugar do nginx em 8081).
- As imagens de dev usam a tag `:dev`. Para voltar ao modo normal: `docker compose up -d --build`.

## Desenvolvimento sem Docker (opcional)

Requer Node 22.12+ e Postgres, Redis (e opcionalmente Kafka) locais.

```bash
npm install
npm run build                       # pacotes, serviços, site e admin
# cada serviço: DATABASE_URL, REDIS_URL, GRPC_PORT, HTTP_PORT e as *_GRPC_URL (veja docker-compose.yml)
cd services/content-service && node dist/main.js
cd apps/admin && npm run dev        # http://localhost:5173 (proxy /api → BFF)
cd apps/site && npm run dev         # http://localhost:4321
cd tools/mock-courses-api && node server.mjs
cd tools/plugin-registry && node server.mjs        # PLUGIN_REGISTRY_URL=http://localhost:8090 no plugin-service
cd plugins-remote/updates/backend && npm install && node server.mjs   # backend em localhost:50070
```

Verificações:

```bash
npm run lint:proto        # buf lint dos contratos gRPC
npm run lint:openapi      # redocly lint do BFF e da API de cursos
npm run typecheck:schemas # schemas Drizzle
cd services/<serviço> && npm run db:generate   # nova migração após mudar o schema
```

## Estrutura

```
packages/contracts     proto (gRPC) e openapi (BFF)
packages/db-kit        colunas e regras comuns do Drizzle (versionamento, outbox)
packages/layout-engine CSS de layout responsivo (publicação e editor)
packages/service-kit   bootstrap NestJS, gRPC, banco, outbox, cache
packages/plugin-sdk    contrato de plugins (schema do manifesto e tipos)
services/*             microsserviços e BFF
apps/site              site público (Astro)
apps/admin             painel (React + Vite + TanStack Router/Query + OpenLab UI + vanilla-extract)
plugins/courses        plugin do build: cursos de uma API externa
plugins-remote/updates plugin do registro remoto com backend próprio (Mural de novidades)
tools/plugin-registry  registro de plugins de exemplo (índice + arquivos com sha256)
tools/mock-courses-api API de cursos de exemplo
.devops/docker/        Dockerfiles e nginx do admin
```

### Implementação anterior

O código que já estava neste repositório continua aqui, sem alterações e fora das imagens e do `docker-compose.yml`:

```
apps/content-service   páginas e componentes em Go (MongoDB, RabbitMQ), porta 8080 (a mesma do BFF: não rode os dois juntos)
apps/metadata-service  esqueleto em Go
apps/frontend          Next.js com a tabela de páginas (dados fixos), porta 3000
libs/                  go-common e ts-common
dev.docker-compose.yaml, go.work, .devops/k8s (o Makefile mantém make legacy-content e make legacy-tidy)
```

O equivalente em Go de rascunho, publicação, componentes e eventos hoje está em `services/content-service` (NestJS).
O repositório passou de Yarn para npm workspaces: use `npm install` e, para o Next.js, `npm run dev -w frontend`.

## Problemas comuns

- **Algum serviço não fica healthy**: `docker compose logs <serviço>`. Os serviços esperam Postgres, Redis e Kafka
  saudáveis; o primeiro build pode demorar.
- **Imagens dos cursos não aparecem**: a API de exemplo serve imagens em `http://localhost:4010`; a porta 4010 precisa
  estar livre.
- **Upload de mídia falha**: o navegador envia direto ao MinIO em `http://localhost:9000` (`S3_PUBLIC_ENDPOINT`).
- **MinIO**: a MinIO deixou de publicar imagens da edição comunitária; o compose usa `cgr.dev/chainguard/minio`.
  Para usar outra imagem compatível com S3, defina `MINIO_IMAGE` no `.env`.
