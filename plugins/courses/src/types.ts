export interface Offering {
  code: string;
  unitName?: string;
  city?: string;
  state?: string;
  startsOn: string;
  endsOn?: string;
  schedule?: string;
  shift?: 'MANHA' | 'TARDE' | 'NOITE' | 'INTEGRAL' | 'LIVRE';
  seatsAvailable?: number;
  price?: { amount: number; currency: string };
  enrollmentUrl?: string;
}

export interface Course {
  id: string;
  slug: string;
  title: string;
  summary?: string;
  description?: string;
  modality?: 'PRESENCIAL' | 'EAD' | 'HIBRIDO';
  level?: string;
  workloadHours?: number;
  imageUrl?: string;
  categories?: string[];
  enrollmentUrl?: string;
  offerings?: Offering[];
  updatedAt?: string;
}

export interface CourseListData {
  items: Course[];
  total?: number;
  nextCursor?: string;
  detailBasePath?: string;
}
