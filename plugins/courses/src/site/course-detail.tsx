import { defineBlock, type BlockRenderProps } from '@cms/plugin-sdk';
import type { Course } from '#types';

export interface CourseDetailProps {
  showImage?: boolean;
  offeringsHeading?: string;
  ctaLabel?: string;
  noOfferingsMessage?: string;
  ctaTarget?: 'SAME_TAB' | 'NEW_TAB';
}

const money = (amount: number, currency: string, locale: string) =>
  new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount / 100);
const date = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));

function CourseDetail({
  props,
  data: course,
  ctx: context,
}: BlockRenderProps<CourseDetailProps, Course | null>) {
  // a página responde 404 quando a fonte SINGLE não encontra o item
  if (!course) return null;
  const newTab = (props.ctaTarget ?? 'NEW_TAB') === 'NEW_TAB';
  const linkProps = newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {};
  const offerings = Array.isArray(course.offerings) ? course.offerings : [];
  return (
    <article className="course-detail">
      <header>
        <h1>{course.title}</h1>
        {course.summary && <p className="course-detail__summary">{course.summary}</p>}
        <p className="course-detail__meta">
          {course.modality && <span>{course.modality}</span>}
          {course.level && <span>{course.level}</span>}
          {course.workloadHours ? <span>{course.workloadHours} horas</span> : null}
        </p>
      </header>
      {props.showImage !== false && course.imageUrl && (
        <img
          src={course.imageUrl}
          alt=""
          width={1200}
          height={675}
          fetchPriority="high"
        />
      )}
      {course.description && (
        <div className="course-detail__description">{course.description}</div>
      )}
      <section aria-labelledby="turmas">
        <h2 id="turmas">{props.offeringsHeading ?? 'Turmas com inscrições abertas'}</h2>
        {offerings.length === 0 ? (
          <p>{props.noOfferingsMessage ?? 'No momento não há turmas abertas.'}</p>
        ) : (
          <table className="course-detail__offerings">
            <thead>
              <tr>
                <th>Turma</th>
                <th>Local</th>
                <th>Início</th>
                <th>Horário</th>
                <th>Vagas</th>
                <th>Valor</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {offerings.map((offering) => (
                <tr key={offering.code}>
                  <td>{offering.code}</td>
                  <td>
                    {[offering.unitName, offering.city].filter(Boolean).join(' · ')}
                  </td>
                  <td>{date(offering.startsOn, context.locale)}</td>
                  <td>{offering.schedule ?? '—'}</td>
                  <td>{offering.seatsAvailable ?? '—'}</td>
                  <td>
                    {offering.price
                      ? money(
                          offering.price.amount,
                          offering.price.currency,
                          context.locale,
                        )
                      : '—'}
                  </td>
                  <td>
                    {(offering.enrollmentUrl ?? course.enrollmentUrl) && (
                      <a
                        href={offering.enrollmentUrl ?? course.enrollmentUrl}
                        {...linkProps}
                        data-track={`course-cta:${course.slug}:${offering.code}`}
                      >
                        {props.ctaLabel ?? 'Quero me inscrever'}
                        {newTab && (
                          <span className="visually-hidden"> (abre em nova aba)</span>
                        )}
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </article>
  );
}

export default defineBlock<CourseDetailProps, Course | null>({
  rendererKey: 'cms.courses/course-detail',
  component: CourseDetail,
});
