import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import type { Course, CourseListData } from '../types';

export interface CourseListProps {
  heading?: string;
  display?: 'CARDS' | 'LIST';
  columns?: number;
  showFilters?: boolean;
  showNextOffering?: boolean;
  emptyMessage?: string;
  pageSize?: number;
}

const dateFmt = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));

function nextOffering(c: Course) {
  return [...(Array.isArray(c.offerings) ? c.offerings : [])].sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0];
}

function CourseList({ props, data, ctx }: BlockRenderProps<CourseListProps, CourseListData>) {
  const items = data?.items ?? [];
  const basePath = data?.detailBasePath ?? '/cursos';
  return (
    <section className="course-list" data-display={props.display ?? 'CARDS'} style={{ ['--cols' as string]: String(props.columns ?? 3) }}>
      {props.heading && <h2>{props.heading}</h2>}
      {props.showFilters !== false && (
        <form className="course-list__filters" method="get" role="search">
          <label>
            Buscar
            <input type="search" name="q" />
          </label>
          <label>
            Modalidade
            <select name="modalidade" defaultValue="">
              <option value="">Todas</option>
              <option value="PRESENCIAL">Presencial</option>
              <option value="EAD">EAD</option>
              <option value="HIBRIDO">Híbrido</option>
            </select>
          </label>
          <button type="submit">Filtrar</button>
        </form>
      )}
      {items.length === 0 ? (
        <p className="course-list__empty">{props.emptyMessage ?? 'Nenhum curso encontrado.'}</p>
      ) : (
        <ul className="course-list__items">
          {items.map((c) => {
            const next = props.showNextOffering !== false ? nextOffering(c) : undefined;
            return (
              <li key={c.id} className="course-card" data-track={`course-card:${c.slug}`}>
                {c.imageUrl && <img src={c.imageUrl} alt="" loading="lazy" width={480} height={270} />}
                <h3><a href={`${basePath}/${c.slug}`}>{c.title}</a></h3>
                {c.summary && <p>{c.summary}</p>}
                <p className="course-card__meta">
                  {c.modality && <span>{c.modality}</span>}
                  {c.workloadHours ? <span>{c.workloadHours} h</span> : null}
                </p>
                {next && <p className="course-card__next">Próxima turma: {dateFmt(next.startsOn, ctx.locale)}{next.city ? ` · ${next.city}` : ''}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default defineBlock<CourseListProps, CourseListData>({ rendererKey: 'cms.courses/course-list', component: CourseList });
