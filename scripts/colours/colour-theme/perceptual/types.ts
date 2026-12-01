export type Reading = {
  component: string;
  theme: 'light' | 'dark';
  family: string;
  surface: 'canvas' | 'primary' | 'floating';
  strip: string;
  group: string;
  state: string;
  colour: string;
  ref: string;
};

export type Severity = 'blocking' | 'advisory';

export type Finding = {
  id: string;
  severity: Severity;
  pass: boolean;
  where: string;
  detail: string;
};
