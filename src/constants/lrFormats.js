// The Lorry Receipt layouts the server can print. Ids match the backend's
// utils/lrFormats.js; the pictures in public/lr-formats are page one of each
// layout with sample data.
export const LR_FORMATS = [
  {
    id: 'standard',
    name: 'Standard',
    description: 'The original TrackOwl layout. One copy per page.',
  },
  {
    id: 'boxed',
    name: 'Goods Consignment Note',
    description: 'Grey boxed layout with driver details. Two copies on each A4 page.',
    perPage: 2,
  },
  {
    id: 'ruled',
    name: 'Consignment Note with Charges',
    description: 'Ruled lines and a full list of charges. One copy per page.',
  },
  {
    id: 'landscape',
    name: 'Red Consignment Note',
    description: 'Red landscape layout with caution, insurance and notice. One copy per page.',
  },
];

// What each copy is headed with until the user types their own. The length is
// also the most copies an LR can have.
export const DEFAULT_COPY_LABELS = [
  'ORIGINAL - CONSIGNOR COPY',
  'DUPLICATE - CONSIGNEE COPY',
  'TRIPLICATE - DRIVER COPY',
  'QUADRUPLICATE - OFFICE COPY',
  'EXTRA - BOOK COPY',
];
