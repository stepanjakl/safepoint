import 'server-only';

export type RefusalCode = 'NOT_FOUND' | 'CONFLICT' | 'BAD_REQUEST';

export class Refused extends Error {
  readonly code: RefusalCode;
  constructor(message: string, code: RefusalCode = 'CONFLICT') {
    super(message);
    this.code = code;
    this.name = 'Refused';
  }
}
