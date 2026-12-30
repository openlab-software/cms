import { useState } from 'react';
import { defineAdmin, type RowsProps } from '@cms/plugin-sdk/admin';
import { textOf } from '@cms/plugin-sdk/ui';
import './styles.css';

const GROUPS = [
  { status: 'Ativo', title: 'Recebem' },
  { status: 'Falta confirmar', title: 'Falta confirmar' },
  { status: 'Saiu', title: 'Saíram' },
];

/** Lista de envio, separada por quem já pode receber. */
function Subscribers({ rows, actions }: RowsProps) {
  const [status, setStatus] = useState('Ativo');
  const people = rows.filter((row) => row.Situação === status);
  return (
    <div className="letter-list">
      <div className="letter-groups" role="group" aria-label="Situação dos inscritos">
        {GROUPS.map((group) => (
          <button
            key={group.status}
            type="button"
            aria-pressed={group.status === status}
            onClick={() => setStatus(group.status)}
          >
            <b className="plug-num">
              {rows.filter((row) => row.Situação === group.status).length}
            </b>
            {group.title}
          </button>
        ))}
      </div>
      {people.length === 0 && <p className="plug-muted">Ninguém nesta situação.</p>}
      <ul className="plug-list">
        {people.map((person) => (
          <li key={textOf(person.id)}>
            <span>
              {textOf(person['E-mail'])}
              <span className="plug-muted">{textOf(person.Nome)}</span>
            </span>
            <span className="plug-muted plug-num">
              {!!person['Confirmado em'] &&
                `Confirmou em ${textOf(person['Confirmado em'])}`}
            </span>
            {status !== 'Saiu' && actions(person)}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default defineAdmin({ views: { 'list-subscribers': Subscribers } });
