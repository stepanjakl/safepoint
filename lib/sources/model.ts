export type SourceKind = 'google-sheets' | 'database';

export const SOURCE_KINDS: Record<
  SourceKind,
  {
    name: string;
    noun: string;
    mark: string;
    resource: { singular: string; plural: string };
    open: string;
  }
> = {
  'google-sheets': {
    name: 'Google Sheets',
    noun: 'sheet',
    mark: 'source-mark-sheets',
    resource: { singular: 'tab', plural: 'tabs' },
    open: 'Open in Google Sheets',
  },
  database: {
    name: 'Database',
    noun: 'database',
    mark: 'source-mark-sheets',
    resource: { singular: 'table', plural: 'tables' },
    open: 'Open the database',
  },
};

type ValueAt = {
  resource: string;
  column: { index: number; header: string };
  row: { index: number; key?: string };
};
type BlockAt = {
  top: number;
  left: number;
  bottom: number;
  right: number;
};
type SourceAddressing = {
  value: (at: ValueAt) => string;
  block: (at: BlockAt) => string;
  blockStart: (block: string) => { top: number; left: number } | null;
  resourceOf: (value: string) => string | null;
};

const a1 = (column: number, row: number) => {
  let letters = '';
  for (let n = column + 1; n > 0; n = Math.floor((n - 1) / 26))
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return `${letters}${row + 1}`;
};

const SOURCE_ADDRESSING: Record<SourceKind, SourceAddressing> = {
  'google-sheets': {
    value: ({ resource, column, row }) =>
      `${resource}!${a1(column.index, row.index)}`,
    block: ({ top, left, bottom, right }) =>
      `${a1(left, top)}:${a1(right, bottom)}`,
    blockStart: (block) => {
      const match = /^([A-Z]+)(\d+)(?::|$)/.exec(block);
      if (!match) return null;
      const left =
        [...match[1]!].reduce(
          (n, letter) => n * 26 + letter.charCodeAt(0) - 64,
          0,
        ) - 1;
      return { top: Number(match[2]) - 1, left };
    },
    resourceOf: (value) => {
      const at = value.lastIndexOf('!');
      return at > 0 ? value.slice(0, at) : null;
    },
  },
  database: {
    value: ({ resource, column, row }) =>
      `${resource}[${row.key ?? `row ${row.index + 1}`}].${column.header}`,
    block: ({ top, left, bottom, right }) =>
      `rows ${top + 1}-${bottom + 1}, columns ${left + 1}-${right + 1}`,
    blockStart: (block) => {
      const match = /^rows (\d+)-\d+, columns (\d+)-\d+$/.exec(block);
      return match
        ? { top: Number(match[1]) - 1, left: Number(match[2]) - 1 }
        : null;
    },
    resourceOf: (value) => {
      const at = value.indexOf('[');
      return at > 0 ? value.slice(0, at) : null;
    },
  },
};

export type SourceTerms = (typeof SOURCE_KINDS)[SourceKind] & {
  address: SourceAddressing;
};

export const sourceTermsOf = (
  kind: SourceKind = 'google-sheets',
): SourceTerms => ({
  ...SOURCE_KINDS[kind],
  address: SOURCE_ADDRESSING[kind],
});

export type SourceDeclaration = {
  id: string;
  kind: SourceKind;
  label: string;
};

export const SOURCES = [
  {
    id: 'brunch-store-sheet',
    kind: 'google-sheets',
    label: 'Brunch store sheet',
  },
] as const satisfies readonly SourceDeclaration[];

export type SourceId = (typeof SOURCES)[number]['id'];

export function cellUrl(
  kind: SourceKind,
  url: string,
  resourceId: number | undefined,
  cell: string,
): string {
  switch (kind) {
    case 'google-sheets': {
      if (resourceId === undefined) return url;
      const base = url.replace(/[?#].*$/, '').replace(/\/(edit)?$/, '');
      return `${base}/edit#gid=${resourceId}&range=${cell}`;
    }
    case 'database':
      return url;
  }
}

export function sourceById(id: string): SourceDeclaration | undefined {
  return SOURCES.find((source) => source.id === id);
}

export type SourceUse = {
  source: SourceId;
  inputs: readonly string[];
  outputs: readonly string[];
};

export type SourceResource = {
  name: string;
  rows: number;
  columns: string[];
};

export type SourceSummary = {
  readId: string;
  readAt: string;
  origin: 'live' | 'captured';
  title: string | null;
  url: string | null;
  resources: SourceResource[];
};

export type SourceValues = {
  readId: string;
  resources: { name: string; values: unknown[][] }[];
};

export function columnsOf(values: unknown[][]): string[] {
  const header = (values[0] ?? []).map((cell) =>
    cell === null || cell === undefined ? '' : String(cell).trim(),
  );
  while (header.length && header.at(-1) === '') header.pop();
  return header;
}
