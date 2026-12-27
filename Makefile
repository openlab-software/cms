# Comandos úteis para desenvolver o CMS. Rode `make` (ou `make help`) para ver a lista.
#
# Exemplos:
#   make dev                   modo dev interativo: portas + menu (logs, restart, rebuild)
#   make logs s=bff            acompanha os logs do BFF
#   make restart s=content-service
#   make db-generate s=catalog-service

COMPOSE     := docker compose
COMPOSE_DEV := docker compose -f docker-compose.yml -f docker-compose.dev.yml

# serviço alvo dos comandos que aceitam um (make logs s=bff)
s ?=

.DEFAULT_GOAL := help
.PHONY: help setup env install \
        dev dev-logs dev-up watch up down stop restart rebuild ps logs shell clean \
        build lint lint-proto lint-openapi typecheck db-generate psql redis-cli \
        legacy-content legacy-tidy

help: ## Lista os comandos
	@awk 'BEGIN {FS = ":.*## "} \
	  /^##@/ { printf "\n\033[1m%s\033[0m\n", substr($$0, 5) } \
	  /^[a-zA-Z_-]+:.*## / { printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)
	@echo
	@echo "  Comandos com s=<serviço> agem num só serviço (ex.: make logs s=bff)."

##@ Primeiros passos

setup: env install ## Prepara o ambiente: cria o .env e instala as dependências
	@echo "Pronto. Rode 'make dev' para subir o CMS com hot reload."

env: ## Cria o .env a partir do .env.example (não sobrescreve um existente)
	@test -f .env && echo ".env já existe" || (cp .env.example .env && echo ".env criado; troque SECRETS_KEY")

install: ## Instala as dependências npm no host (editor, lint, typecheck)
	npm install

##@ Desenvolvimento (Docker com hot reload)

dev: ## Modo dev interativo: sobe tudo, mostra as portas e abre um menu (logs, restart, rebuild)
	@./scripts/dev.sh

dev-logs: ## Modo dev sem menu: sobe tudo com watch e mostra os logs direto
	$(COMPOSE_DEV) up --build --watch

dev-up: ## Sobe tudo em modo dev em segundo plano, sem watch
	$(COMPOSE_DEV) up -d --build

watch: ## Liga só o watch com os containers de dev já rodando
	$(COMPOSE_DEV) watch

##@ Containers

up: ## Sobe tudo em modo normal (imagens de produção)
	$(COMPOSE) up -d --build

down: ## Para e remove os containers (mantém os dados)
	$(COMPOSE) down

stop: ## Para os containers sem removê-los (s=<serviço> para um só)
	$(COMPOSE) stop $(s)

restart: ## Reinicia os containers (s=<serviço> para um só)
	$(COMPOSE) restart $(s)

rebuild: ## Reconstrói e recria em modo dev (s=<serviço> para um só)
	$(COMPOSE_DEV) up -d --build $(s)

ps: ## Mostra o estado dos containers
	$(COMPOSE) ps --format 'table {{.Service}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'

logs: ## Acompanha os logs (s=<serviço> para um só)
	$(COMPOSE) logs -f --tail=100 $(s)

shell: ## Abre um shell num container (s=<serviço>, obrigatório)
	@test -n "$(s)" || (echo "use: make shell s=<serviço>" && exit 1)
	$(COMPOSE) exec $(s) sh

clean: ## APAGA containers e volumes (banco, Kafka, MinIO): pede confirmação
	@read -p "Isso apaga todos os dados locais do CMS. Continuar? [s/N] " ok && [ "$$ok" = "s" ]
	$(COMPOSE) down -v --remove-orphans

##@ Código

build: ## Compila pacotes, serviços, site e admin no host
	npm run build

lint: lint-proto lint-openapi ## Roda todos os lints

lint-proto: ## buf lint dos contratos gRPC
	npm run lint:proto

lint-openapi: ## redocly lint do BFF e da API de cursos
	npm run lint:openapi

typecheck: ## Checa os tipos dos schemas Drizzle
	npm run typecheck:schemas

db-generate: ## Gera migração após mudar o schema (s=<serviço>, obrigatório)
	@test -n "$(s)" || (echo "use: make db-generate s=<serviço>" && exit 1)
	cd services/$(s) && npm run db:generate

##@ Banco e cache

psql: ## Abre o psql no Postgres do compose
	$(COMPOSE) exec postgres sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

redis-cli: ## Abre o redis-cli no Redis do compose
	$(COMPOSE) exec redis redis-cli

##@ Implementação anterior (Go)

legacy-content: ## Roda o content-service antigo em Go com air (porta 8080, conflita com o BFF)
	cd apps/content-service && air

legacy-tidy: ## go mod tidy no content-service antigo
	cd apps/content-service && go mod tidy
