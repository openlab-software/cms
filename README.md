# OpenLab CMS

CMS modular para sites dinâmicos (de institucionais a lojas). Este repositório reúne o produto todo: backend em
microsserviços NestJS falando gRPC, BFF REST, site em Astro, painel em React/Vite, sistema de plugins com loja e
um plugin de exemplo (**Cursos**) que lê uma API externa. A interface usa o [OpenLab UI](https://github.com/openlab-software/ui).

> **Senhas padrão.** O CMS sobe com senhas e segredos conhecidos, para rodar na sua máquina. Antes de publicar, siga
> [Colocar na internet](#colocar-na-internet).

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
| Login (Keycloak) | http://localhost:8180 — console em `/admin` (admin / troque-esta-senha), só para manutenção |
| BFF (REST) | http://localhost:8080 — contrato em `packages/contracts/openapi/bff.openapi.yaml` |
| API de cursos de exemplo | http://localhost:4010/courses |
| Registro de plugins de exemplo | http://localhost:8090/index.json |
| Console do MinIO | http://localhost:9001 (minioadmin / minioadmin) |
| DbGate (banco de dados e diagramas) | http://localhost:8082 (cmsadmin / CmsAdmin1). Diagrama: botão direito na tabela → **Show diagram**, ou **+** → **ER Diagram** |

Na primeira subida, o content-service cria o site, o idioma pt-BR, os blocos do core e a página inicial publicada, e o
identity-service cria quem administra: entre no admin com **admin@cms.local** / **troque-esta-senha** (`ADMIN_EMAIL` e
`ADMIN_PASSWORD` no `.env`). A senha é temporária, e a troca é pedida ao entrar.

Para experimentar os outros papéis, já vêm três contas de exemplo, todas com a senha **senha-de-exemplo**
(`EXAMPLE_USERS_PASSWORD`; vazio não cria nenhuma):

| Papel | E-mail |
|---|---|
| Leitor | leitor@cms.local |
| Editor | editor@cms.local |
| Publicador | publicador@cms.local |

Elas só são criadas com o admin em `localhost`. Se você as remover em **Usuários**, elas não voltam ao reiniciar.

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
   ou agendada depois de aprovada. Convide outra pessoa em **Usuários** para testar a aprovação por quem não enviou.
8. **Fragmentos**: edite o cabeçalho e o rodapé do site no mesmo editor (ou clique neles ao editar uma página). **Redirects**: crie redirects e teste URLs;
   ao mudar o endereço de uma página publicada, um 301 é criado sozinho.

Se a instalação de um plugin falhar num passo, tudo o que já tinha sido criado é desfeito (veja *Plugins instalados → registro*).

### Publicar as imagens

O compose nomeia as imagens como `cms/<serviço>:${CMS_VERSION}`. Para enviar a um registro:

```bash
CMS_VERSION=0.1.0 docker compose build
for s in content-service catalog-service media-service engagement-service analytics-service \
         integration-service plugin-service delivery-service identity-service bff site admin; do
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
                                 └─► identity (pessoas e papéis por site) ──► Keycloak (login e tokens)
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

## Login, papéis e segurança entre serviços

```
navegador ──cookie HttpOnly──► BFF ──token do serviço + token da pessoa──► serviços
     └──────── login ────────► Keycloak ◄──── chaves públicas para conferir os tokens ────┘
```

- **Login das pessoas**: OIDC, Authorization Code com PKCE, conduzido pelo BFF. O navegador recebe só um cookie `HttpOnly`;
  os tokens ficam no Redis, cifrados com uma chave que só esse cookie tem. A sessão dura até 12 horas, ou 2 horas parada.
- **Entre serviços**: OAuth2 Client Credentials. Cada serviço que chama outro tem o próprio cliente no Keycloak, e o token dele só
  vale nos destinos permitidos (mapeadores de audiência em `.devops/keycloak/import/cms-realm.json`). O destino confere os dois
  tokens e usa a pessoa do token como autora, nunca a que vem no pedido. O backend de um plugin não recebe nenhum token do CMS.
- **Papéis, por site** (cada um inclui o anterior): **Leitor** consulta; **Editor** cria e edita rascunhos; **Publicador** aprova,
  publica e muda o que já está no ar (redirects, endereços, tema em uso) e vê os inscritos da newsletter; **Administrador** cuida
  de usuários, plugins, conexões e regras de aprovação. São conferidos no BFF a cada pedido: tirar o acesso vale na hora.
- **O site público** continua sem login.

Ao criar uma rota no BFF, anote o papel com `@Access('EDITOR')`: sem isso ela responde 403. Ao criar um método gRPC chamado pelo BFF,
diga em `src/grpc/access.ts` do serviço de que site é o que ele recebe: sem isso ele também recusa. Se um serviço passar a chamar
outro, inclua o destino nos mapeadores do cliente dele.

### Usuários

Em **Usuários**, quem administra convida por e-mail e escolhe o papel. Sem envio de e-mail configurado, o painel mostra uma senha
temporária para repassar; com `SMTP_*` no `.env`, a pessoa recebe um link e o login ganha “Esqueci a senha”.

**Entrar com Google**: crie um *ID do cliente OAuth* (aplicativo da Web) no
[Google Cloud](https://console.cloud.google.com/apis/credentials) com o URI de redirecionamento
`<KEYCLOAK_PUBLIC_URL>/realms/cms/broker/google/endpoint`, preencha `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no `.env` e rode
`docker compose up -d`. Só entra quem foi convidado com o mesmo e-mail. O botão segue o `.env`: esvaziar os valores o desliga.
Quem recebeu uma senha temporária cria a própria senha no primeiro acesso, mesmo entrando com Google; depois disso, basta o botão.

### Colocar na internet

1. Troque no `.env` **todas** as senhas e segredos (`ADMIN_PASSWORD`, `KEYCLOAK_ADMIN_PASSWORD`, `*_CLIENT_SECRET`, `SECRETS_KEY`,
   Postgres, S3, DbGate) antes da primeira subida: os segredos dos clientes são lidos só nela.
   Deixe `EXAMPLE_USERS_PASSWORD` vazio e, se o banco já foi usado em `localhost`, remova as contas de exemplo em **Usuários**.
2. Ponha HTTPS na frente do admin e do Keycloak e informe os endereços em `ADMIN_PUBLIC_URL` e `KEYCLOAK_PUBLIC_URL`. O proxy
   precisa enviar `X-Forwarded-*`. Não publique `/admin` nem `/realms/master` do Keycloak.
3. O gRPC entre os serviços, o Postgres, o Redis e o Kafka não usam TLS: mantenha-os numa rede privada. Se os serviços ficarem em
   máquinas diferentes, os tokens passam pela rede, e o tráfego precisa ser cifrado (malha com mTLS ou VPN).

## Interface: OpenLab UI

- **Admin**: componentes de `@openlab-ui/react`, atrás de uma camada fina em `apps/admin/src/ui/components.tsx`. Telas novas usam
  essa camada, nunca CSS próprio para botão, campo, tabela ou diálogo.
- **Campos**: escolher vem antes de digitar. `ui/fields.tsx` tem botões de opção, chave, contador, faixa, lista com busca, etiquetas e duração;
  `ui/pickers.tsx` tem os que conhecem o site: página, link, itens de menu, fragmento, imagem e caminho.
- **Formulários de blocos e plugins** saem do JSON Schema (`ui/SchemaForm.tsx`). O tipo escolhe o campo (`enum` → botões ou lista, `boolean` → chave,
  número com faixa curta → controle deslizante, `array` → etiquetas, ou lista de itens com formulário próprio quando `items` é um objeto) e `x-ui` ajusta: `widget` (`segmented`, `number`, `duration`, `link`, `links`,
  `image`, `fragment`, `path`, `icon`), `itemLabel` (nome de um item da lista), `labels` (nomes dos valores), `help`, `advanced` (vai para “Opções avançadas”), `showWhen` (só aparece quando o
  outro campo indicado está preenchido) e `order`. Valor desconhecido cai no campo do tipo.
- **Blocos do core**: ficam em `packages/blocks`, um componente React por bloco, usado no site (só HTML, sem JavaScript, salvo os de `ISLANDS` em
  `apps/site/scripts/gen-blocks.mjs`) e no editor. Para criar um: o componente e a entrada em `coreBlocks`, a definição em
  `services/content-service/src/infrastructure/core-blocks.ts` e o ícone em `apps/admin/src/editor/blockIcons.ts`. Seção, título, texto, imagem, botão,
  menu, caixa e fragmento ainda têm um componente Astro (`apps/site/src/blocks`) e uma prévia em `editor/Canvas.tsx`.
- **Tokens**: `apps/admin/src/ui/theme.css.ts` aplica as cores da marca ao contrato de `@openlab-ui/core`; nenhum outro arquivo do admin define cores.
- **Tema do site**: cores, fontes, espaços e cantos são editados no admin em **Aparência → Temas**, com prévia ao vivo, rascunho e
  versões. As opções, os valores padrão (OpenLab UI), o catálogo de temas prontos (`THEME_PRESETS`) e o CSS ficam em `packages/layout-engine/src/theme.ts`, usado pelo
  content-service (valida e gera o CSS na publicação), pelo site e pelo admin. Para criar uma opção: acrescente-a em `THEME_TOKENS` e a
  variável em `themeVariables`; ela aparece sozinha no formulário. Blocos, inclusive os de plugins, leem só as variáveis `--cms-*`.
  Uma fonte nova também precisa ser importada em `Layout.astro` (site) e `editor/siteFonts.ts` (admin).
- **Regras** (DESIGN.md do OpenLab UI): raio 0, só Geist Mono, sem sombra em repouso; vermelho só para erro e destruição.
- **Cores do admin**: as do Manual de Identidade Visual do OpenLab, definidas só em `apps/admin/src/ui/theme.css.ts`. Verde Profundo para ação e seleção, Floresta Noturna no menu e na barra do editor, Verde Névoa em destaques. Situações: verde = no ar, névoa = em revisão ou agendado, âmbar = rascunho ou atenção, vermelho = falha, cinza = neutro. O site público usa o próprio tema.

## O que está pronto e o que fica para depois

| Pronto | Depois |
|---|---|
| Editor visual: paleta, arrastar e soltar em linhas e lado a lado (@dnd-kit/react), canvas por tamanho de tela, inspetor com seletores de página, fragmento e imagem, desfazer/refazer, salvamento automático | Edição de traduções no editor, templates editáveis |
| Fluxo editorial: revisão, aprovação (com regras por tipo), pedir alterações, comentários por bloco, agendamento de publicação e de retirada, publicação emergencial com justificativa | Várias etapas de aprovação, notificações por e-mail, prévia por link |
| Temas do site: vários por site e um em uso, catálogo de temas prontos, prévia ao vivo, aviso de contraste, versões | Logotipo e favicon pelo admin, tema por página, modo escuro automático, revisão e agendamento de temas na tela |
| Fragmentos (cabeçalho, rodapé, trechos reutilizáveis) com o mesmo versionamento e posição por caminho | Menus como tipo próprio |
| Redirects exatos, por prefixo e por expressão regular, teste de URL, 301 automático ao mudar endereço | Importação em lote, relatório de 404 |
| Registro remoto de plugins (índice + sha256) e plugins com backend próprio (eventos, ações, blocos renderizados no servidor) | Assinatura de pacotes, upgrade de versão com migração, telas próprias de plugins no admin |
| Login (e-mail e senha, Google), usuários e papéis por site, tokens OAuth2 entre serviços | Tela de auditoria, criar sites pelo painel, verificação em duas etapas |
| Coleções, fontes de dados, conector REST com JSONata, mídia, newsletter, métricas | |

Chamadas a operações ainda não implementadas retornam `501`/`UNIMPLEMENTED` com a mensagem “Ainda não disponível”.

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

Requer Node 22.12+ e Postgres, Redis, Keycloak com o realm de `.devops/keycloak/import` (e opcionalmente Kafka) locais.

```bash
npm install
npm run build                       # pacotes, serviços, site e admin
# cada serviço: DATABASE_URL, REDIS_URL, GRPC_PORT, HTTP_PORT, as *_GRPC_URL, OIDC_* e SERVICE_CLIENT_SECRET (veja docker-compose.yml)
cd services/content-service && node dist/main.js
cd apps/admin && npm run dev        # http://localhost:5173 (proxy /api → BFF)
cd apps/site && npm run dev         # http://localhost:4321
cd tools/mock-courses-api && node server.mjs
cd tools/plugin-registry && node server.mjs        # PLUGIN_REGISTRY_URL=http://localhost:8090 no plugin-service
cd plugins-remote/updates/backend && npm install && node server.mjs   # backend em localhost:50070
```

Verificações:

```bash
npm run lint:imports      # nenhum import de pasta anterior ('../')
npm run lint:code         # nomes declarativos e linhas de até 90 colunas
npm run format            # formata o código com o Prettier (largura 90)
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
.devops/keycloak/      realm (clientes, audiências, regras de senha) e tela de login
```

### Imports

Um módulo só importa por caminho relativo da própria pasta para baixo (`./x`); `../x` não passa no CI. Para o resto:

| Onde | Como | Configuração |
|---|---|---|
| `apps/admin`, `apps/site` | `@/lib/api` → `src/lib/api` | `paths` no `tsconfig.json` (e `alias` no `vite.config.ts` do admin) |
| `services/*` | `#application/kinds.js` → `src/application/kinds.ts` | `imports` no `package.json`, resolvido pelo próprio Node em `dist/` |
| `plugins/*` | `#types` → `src/types.ts` | `imports` no `package.json` |
| Entre pacotes | `@cms/<pacote>` | npm workspaces |

### Nomes

Variáveis, parâmetros, funções, tipos e métodos têm nomes declarativos, mesmo que mais longos: `transaction`, não `tx`; `request`, não `req` ou `r`. A regra `cms/declarative-names` (`tools/lint/declarative-names.mjs`) recusa nomes de uma letra e abreviações, e sugere o nome por extenso. Ela roda no CI, no editor de código com a extensão do ESLint e com `npm run lint:code`.

As linhas de código têm no máximo 90 colunas (`@stylistic/max-len` no ESLint, mesma largura do Prettier em `.prettierrc.json`). `npm run format` quebra as linhas de código sozinho; comentários e textos longos são quebrados à mão. Só URLs e expressões regulares podem passar do limite.

Exceções:

- `i` e `j` só como índice (`for`, segundo parâmetro de um callback, `findIndex`); `x` e `y` só como posição.
- `T`, `K` e `V` em tipos genéricos, e `_` para argumentos ignorados.
- Nomes ditados por fora ao desestruturar (`{ ctx }` do contrato dos plugins) e colunas ou campos de API com mais de uma letra.

Para aceitar ou recusar mais abreviações, edite `ABBREVIATIONS` e `SHORT_WORDS` no arquivo da regra. O `<script>` de cliente dentro de um `.astro` não é analisado.

## Problemas comuns

- **O login volta com “Não foi possível entrar”**: abra o admin pelo mesmo endereço de `ADMIN_PUBLIC_URL` (`localhost` e
  `127.0.0.1` são diferentes para os cookies). No `make dev` o endereço é `ADMIN_DEV_URL`.
- **`invalid_client` ou “confira SERVICE_CLIENT_SECRET” nos logs**: o segredo mudou no `.env` depois da primeira subida. Mude
  também no console do Keycloak (realm *cms* → *Clients* → *Credentials*).

- **Algum serviço não fica healthy**: `docker compose logs <serviço>`. Os serviços esperam Postgres, Redis e Kafka
  saudáveis; o primeiro build pode demorar.
- **Imagens dos cursos não aparecem**: a API de exemplo serve imagens em `http://localhost:4010`; a porta 4010 precisa
  estar livre.
- **Upload de mídia falha**: o navegador envia direto ao MinIO em `http://localhost:9000` (`S3_PUBLIC_ENDPOINT`).
- **MinIO**: a MinIO deixou de publicar imagens da edição comunitária; o compose usa `cgr.dev/chainguard/minio`.
  Para usar outra imagem compatível com S3, defina `MINIO_IMAGE` no `.env`.
