import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export interface Person {
  id: string;
  name: string;
}
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Pessoas do site, inclusive as que já saíram: o histórico continua com os nomes. */
export const usePeople = () =>
  useQuery({
    queryKey: ['people'],
    queryFn: () => api<Person[]>('/people'),
    staleTime: 60_000,
  });

/**
 * Nome de quem fez algo. O que foi feito antes de existir login guardou o nome
 * digitado na época, e ele aparece como está.
 */
export function usePersonName() {
  const people = usePeople();
  return (id?: string | null): string => {
    if (!id) return '';
    const person = people.data?.find((candidate) => candidate.id === id);
    if (person) return person.name;
    if (!UUID.test(id)) return id;
    return people.isLoading ? '…' : 'alguém de fora deste site';
  };
}
