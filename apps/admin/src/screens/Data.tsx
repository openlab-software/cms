import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type Collection, type Connection, type DataSource } from '../lib/api';
import { Badge, Button, ErrorBox, PageHead, s, statusTone, Table, TableBody, TableHeader, Td, Th, Tr } from '../ui/components';

export function Collections() {
  const cols = useQuery({ queryKey: ['collections'], queryFn: () => api<Collection[]>('/collections') });
  const sources = useQuery({ queryKey: ['data-sources'], queryFn: () => api<DataSource[]>('/data-sources') });
  const [sel, setSel] = useState<string | null>(null);
  const items = useQuery({ queryKey: ['items', sel], enabled: !!sel, queryFn: () => api<{ items: Record<string, unknown>[]; total: number }>(`/collections/${sel}/items?limit=20`) });
  const preview = useMutation({ mutationFn: (id: string) => api<Record<string, unknown>>(`/data-sources/${id}/preview`, { method: 'POST', body: { useSampleParams: true } }) });
  return (
    <>
      <PageHead title="Coleções e fontes de dados" />
      <ErrorBox error={cols.error} />
      {cols.data?.length === 0 && <span className={s.muted}>Nenhuma coleção. Instale um plugin (ex.: Cursos) ou crie coleções pela API.</span>}
      {(cols.data ?? []).map((c) => (
        <div key={c.id} className={s.card}>
          <div className={s.row}><strong>{c.name}</strong><Badge>{c.sourceKind}</Badge>{c.pluginId && <Badge>{c.pluginId}</Badge>}<span className={s.mono}>{c.code}</span>{c.detailRoutePattern && <span className={s.muted}>detalhe em {c.detailRoutePattern}</span>}</div>
          <div className={s.row}>
            <Button onPress={() => setSel(sel === c.id ? null : c.id)}>{sel === c.id ? 'Ocultar itens' : 'Ver itens'}</Button>
            {(sources.data ?? []).filter((d) => d.collectionId === c.id).map((d) => (
              <Button key={d.id} variant="ghost" onPress={() => preview.mutate(d.id)}>Testar fonte “{d.name}”</Button>
            ))}
          </div>
          {sel === c.id && (items.error ? <ErrorBox error={items.error} /> : (
            <Table>
              <TableHeader><Tr><Th>Título</Th><Th>Slug</Th><Th>Resumo</Th></Tr></TableHeader>
              <TableBody>{(items.data?.items ?? []).map((i, n) => <Tr key={n}><Td>{String(i.title ?? i.name ?? i.id)}</Td><Td>{String(i.slug ?? '')}</Td><Td>{String(i.summary ?? '').slice(0, 120)}</Td></Tr>)}</TableBody>
            </Table>
          ))}
        </div>
      ))}
      <ErrorBox error={preview.error} />
      {preview.data && <div className={s.card}><h2>Resultado da fonte (parâmetros de exemplo)</h2><pre className={s.mono} style={{ maxHeight: 360, overflow: 'auto' }}>{JSON.stringify(preview.data, null, 2)}</pre></div>}
    </>
  );
}

export function Connections() {
  const conns = useQuery({ queryKey: ['connections'], queryFn: () => api<Connection[]>('/connections') });
  const test = useMutation({ mutationFn: (id: string) => api<{ ok: boolean; message: string; latencyMs: number }>(`/connections/${id}/test`, { method: 'POST' }), onSuccess: () => void conns.refetch() });
  return (
    <>
      <PageHead title="Conexões" />
      <ErrorBox error={conns.error ?? test.error} />
      {conns.data?.length === 0 && <span className={s.muted}>Nenhuma conexão. Plugins criam conexões na instalação.</span>}
      {(conns.data ?? []).map((c) => (
        <div key={c.id} className={s.card}>
          <div className={s.row}><strong>{c.name}</strong><Badge>{c.connectorId}</Badge><Badge tone={statusTone(c.health)}>{c.health}</Badge><Badge>{c.mode}</Badge></div>
          <span className={s.muted}>Base: {String((c.config as { baseUrl?: string }).baseUrl ?? '—')} · hosts permitidos: {c.allowedHosts.join(', ')}</span>
          {c.lastError && <div className={s.alert.error}>{c.lastError}</div>}
          <div><Button onPress={() => test.mutate(c.id)} isDisabled={test.isPending}>Testar conexão</Button></div>
          {test.data && test.variables === c.id && <div className={test.data.ok ? s.alert.ok : s.alert.error}>{test.data.message} ({test.data.latencyMs} ms)</div>}
        </div>
      ))}
    </>
  );
}
