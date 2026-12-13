// States and territories. Adding one is a data change: an entry here generates its rule tables
// (<ID>.RULES and <ID>.DNSP.<distributor>), which are then filled from that state's Service and Installation Rules.
// See docs/adding-a-state.md.

export type StateId = 'VIC' | 'NSW';

export interface Jurisdiction {
  id: StateId;
  name: string;
  /** Name of the state's Service and Installation Rules document. */
  sirName: string;
  /** Short form used in references, e.g. "Victorian SIR". */
  sirShort: string;
  /** Electrical safety regulator and the certificate the electrician issues. */
  regulator: string;
  certificate: string;
  distributors: { id: string; name: string }[];
  /** 'active' = in use and its rule tables are required; 'template' = set up but not yet checked. */
  status: 'active' | 'template';
  notes: string;
}

export const JURISDICTIONS: Jurisdiction[] = [
  {
    id: 'VIC',
    name: 'Victoria',
    sirName: 'Victorian Service & Installation Rules',
    sirShort: 'Victorian SIR',
    regulator: 'Energy Safe Victoria',
    certificate: 'Certificate of Electrical Safety (COES)',
    distributors: [
      { id: 'powercor', name: 'Powercor' },
      { id: 'citipower', name: 'CitiPower' },
      { id: 'united_energy', name: 'United Energy' },
      { id: 'jemena', name: 'Jemena' },
      { id: 'ausnet', name: 'AusNet Services' },
    ],
    status: 'active',
    notes: '',
  },
  {
    id: 'NSW',
    name: 'New South Wales',
    sirName: 'Service and Installation Rules of New South Wales',
    sirShort: 'NSW Service and Installation Rules',
    regulator: 'NSW Fair Trading',
    certificate: 'Certificate of Compliance – Electrical Work (CCEW)',
    distributors: [
      { id: 'ausgrid', name: 'Ausgrid' },
      { id: 'endeavour', name: 'Endeavour Energy' },
      { id: 'essential', name: 'Essential Energy' },
    ],
    status: 'template',
    notes: 'Template only: rule tables have no values and NSW-specific requirements have not been reviewed. See docs/adding-a-state.md.',
  },
];

export function jurisdiction(id: string): Jurisdiction {
  return JURISDICTIONS.find((j) => j.id === id) ?? JURISDICTIONS[0];
}

export function distributorName(state: string, id: string): string {
  return jurisdiction(state).distributors.find((d) => d.id === id)?.name ?? id;
}
