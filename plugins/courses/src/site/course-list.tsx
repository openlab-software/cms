import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import type { Course, CourseListData } from '#types';

export interface CourseListProps {
  heading?: string;
  display?: 'CARDS' | 'LIST';
  columns?: number;
  showFilters?: boolean;
  showNextOffering?: boolean;
  emptyMessage?: string;
  pageSize?: number;
}

const formatDate = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(iso));

const MODALITY: Record<string, string> = {
  PRESENCIAL: 'Presencial',
  EAD: 'EAD',
  HIBRIDO: 'Híbrido',
};

function nextOffering(course: Course) {
  return [...(Array.isArray(course.offerings) ? course.offerings : [])].sort(
    (left, right) => left.startsOn.localeCompare(right.startsOn),
  )[0];
}

function CourseList({
  props,
  data,
  ctx: context,
}: BlockRenderProps<CourseListProps, CourseListData>) {
  const items = data?.items ?? [];
  const basePath = data?.detailBasePath ?? '/cursos';
  return (
    <section
      className="course-list"
      data-display={props.display ?? 'CARDS'}
      style={{ ['--cols' as string]: String(props.columns ?? 3) }}
    >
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
        <p className="course-list__empty">
          {props.emptyMessage ?? 'Nenhum curso encontrado.'}
        </p>
      ) : (
        <ul className="course-list__items">
          {items.map((course) => {
            const next =
              props.showNextOffering !== false ? nextOffering(course) : undefined;
            return (
              <li
                key={course.id}
                className="course-card"
                data-track={`course-card:${course.slug}`}
              >
                {course.imageUrl && (
                  <img
                    src={course.imageUrl}
                    alt=""
                    loading="lazy"
                    width={480}
                    height={270}
                  />
                )}
                <div className="course-card__body">
                  <h3>
                    <a href={`${basePath}/${course.slug}`}>{course.title}</a>
                  </h3>
                  {course.summary && <p>{course.summary}</p>}
                  <p>
                    {course.modality && (MODALITY[course.modality] ?? course.modality)}
                  </p>
                </div>
                <div className="course-card__figures">
                  {course.workloadHours ? (
                    <p>
                      <b>{course.workloadHours}</b> horas
                    </p>
                  ) : null}
                  {next && (
                    <p>
                      <b>{formatDate(next.startsOn, context.locale)}</b>
                      próxima turma{next.city ? `, ${next.city}` : ''}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default defineBlock<CourseListProps, CourseListData>({
  rendererKey: 'cms.courses/course-list',
  component: CourseList,
});
