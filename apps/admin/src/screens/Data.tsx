import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { api, type Collection, type Connection, type DataSource } from '@/lib/api';
import {
  Badge,
  Button,
  ErrorBox,
  PageHead,
  styles,
  statusTone,
  Table,
  TableBody,
  TableHeader,
  Td,
  Th,
  Tr,
} from '@/ui/components';

export function Collections() {
  const collections = useQuery({
    queryKey: ['collections'],
    queryFn: () => api<Collection[]>('/collections'),
  });
  const sources = useQuery({
    queryKey: ['data-sources'],
    queryFn: () => api<DataSource[]>('/data-sources'),
  });
  const [selectedCollection, setSelectedCollection] = useState<string | null>(null);
  const items = useQuery({
    queryKey: ['items', selectedCollection],
    enabled: !!selectedCollection,
    queryFn: () =>
      api<{ items: Record<string, unknown>[]; total: number }>(
        `/collections/${selectedCollection}/items?limit=20`,
      ),
  });
  const preview = useMutation({
    mutationFn: (id: string) =>
      api<Record<string, unknown>>(`/data-sources/${id}/preview`, {
        method: 'POST',
        body: { useSampleParams: true },
      }),
  });
  return (
    <>
      <PageHead title="Coleções e fontes de dados" />
      <ErrorBox error={collections.error} />
      {collections.data?.length === 0 && (
        <span className={styles.muted}>
          Nenhuma coleção. Instale um plugin (ex.: Cursos) ou crie coleções pela API.
        </span>
      )}
      {(collections.data ?? []).map((collection) => (
        <div key={collection.id} className={styles.card}>
          <div className={styles.row}>
            <strong>{collection.name}</strong>
            <Badge>{collection.sourceKind}</Badge>
            {collection.pluginId && <Badge>{collection.pluginId}</Badge>}
            <span className={styles.mono}>{collection.code}</span>
            {collection.detailRoutePattern && (
              <span className={styles.muted}>
                detalhe em {collection.detailRoutePattern}
              </span>
            )}
          </div>
          <div className={styles.row}>
            {collection.sourceKind === 'INTERNAL' && !collection.pluginId && (
              <Link
                className={styles.button.secondary}
                to="/colecoes/$collectionId"
                params={{ collectionId: collection.id }}
              >
                Editar itens
              </Link>
            )}
            <Button
              onPress={() =>
                setSelectedCollection(
                  selectedCollection === collection.id ? null : collection.id,
                )
              }
            >
              {selectedCollection === collection.id ? 'Ocultar itens' : 'Ver itens'}
            </Button>
            {(sources.data ?? [])
              .filter((dataSource) => dataSource.collectionId === collection.id)
              .map((dataSource) => (
                <Button
                  key={dataSource.id}
                  variant="ghost"
                  onPress={() => preview.mutate(dataSource.id)}
                >
                  Testar fonte “{dataSource.name}”
                </Button>
              ))}
          </div>
          {selectedCollection === collection.id &&
            (items.error ? (
              <ErrorBox error={items.error} />
            ) : (
              <Table>
                <TableHeader>
                  <Tr>
                    <Th>Título</Th>
                    <Th>Slug</Th>
                    <Th>Resumo</Th>
                  </Tr>
                </TableHeader>
                <TableBody>
                  {(items.data?.items ?? []).map((item, index) => (
                    <Tr key={index}>
                      <Td>{String(item.title ?? item.name ?? item.id)}</Td>
                      <Td>{String(item.slug ?? '')}</Td>
                      <Td>{String(item.summary ?? '').slice(0, 120)}</Td>
                    </Tr>
                  ))}
                </TableBody>
              </Table>
            ))}
        </div>
      ))}
      <ErrorBox error={preview.error} />
      {preview.data && (
        <div className={styles.card}>
          <h2>Resultado da fonte (parâmetros de exemplo)</h2>
          <pre className={styles.mono} style={{ maxHeight: 360, overflow: 'auto' }}>
            {JSON.stringify(preview.data, null, 2)}
          </pre>
        </div>
      )}
    </>
  );
}

export function Connections() {
  const connections = useQuery({
    queryKey: ['connections'],
    queryFn: () => api<Connection[]>('/connections'),
  });
  const test = useMutation({
    mutationFn: (id: string) =>
      api<{ ok: boolean; message: string; latencyMs: number }>(
        `/connections/${id}/test`,
        {
          method: 'POST',
        },
      ),
    onSuccess: () => void connections.refetch(),
  });
  return (
    <>
      <PageHead title="Conexões" />
      <ErrorBox error={connections.error ?? test.error} />
      {connections.data?.length === 0 && (
        <span className={styles.muted}>
          Nenhuma conexão. Plugins criam conexões na instalação.
        </span>
      )}
      {(connections.data ?? []).map((connection) => (
        <div key={connection.id} className={styles.card}>
          <div className={styles.row}>
            <strong>{connection.name}</strong>
            <Badge>{connection.connectorId}</Badge>
            <Badge tone={statusTone(connection.health)}>{connection.health}</Badge>
            <Badge>{connection.mode}</Badge>
          </div>
          <span className={styles.muted}>
            Base: {String((connection.config as { baseUrl?: string }).baseUrl ?? '—')} ·
            hosts permitidos: {connection.allowedHosts.join(', ')}
          </span>
          {connection.lastError && (
            <div className={styles.alert.error}>{connection.lastError}</div>
          )}
          <div>
            <Button
              onPress={() => test.mutate(connection.id)}
              isDisabled={test.isPending}
            >
              Testar conexão
            </Button>
          </div>
          {test.data && test.variables === connection.id && (
            <div className={test.data.ok ? styles.alert.ok : styles.alert.error}>
              {test.data.message} ({test.data.latencyMs} ms)
            </div>
          )}
        </div>
      ))}
    </>
  );
}
