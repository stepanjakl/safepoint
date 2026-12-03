import { describe, expect, it } from 'vitest';

import {
  failureLine,
  SERVER_FAULT,
  serviceReason,
  violatesForeignKey,
} from './failures';

const query = new Error(
  'Failed query: update "runs" set "rulebook_id" = $1 where "runs"."id" = $2\nparams: abcdef012345,run-1',
);

describe('the line a failure shows a person', () => {
  it('is the first line of its message', () => {
    expect(failureLine(new Error('The sheet is gone.\nstack'))).toBe(
      'The sheet is gone.',
    );
    expect(failureLine('Out of quota.')).toBe('Out of quota.');
  });

  it('never carries a database query', () => {
    expect(failureLine(query)).toBe(SERVER_FAULT);
    expect(failureLine(query.message)).toBe(SERVER_FAULT);
  });

  it('falls back when there is nothing to say', () => {
    expect(failureLine(null)).toBe('Failed.');
    expect(failureLine({ message: '' }, 'The read failed.')).toBe(
      'The read failed.',
    );
  });
});

describe('a broken foreign key', () => {
  const broken = (cause: object) => Object.assign(new Error('x'), { cause });

  it('is named by the driver or in its message', () => {
    expect(
      violatesForeignKey(
        broken({ code: '23503', constraint: 'runs_rulebook_fk' }),
        'runs_rulebook_fk',
      ),
    ).toBe(true);
    expect(
      violatesForeignKey(
        broken({
          code: '23503',
          message: 'violates foreign key constraint "runs_rulebook_fk"',
        }),
        'runs_rulebook_fk',
      ),
    ).toBe(true);
  });

  it('is not another constraint or another failure', () => {
    expect(
      violatesForeignKey(
        broken({ code: '23503', constraint: 'runs_read_fk' }),
        'runs_rulebook_fk',
      ),
    ).toBe(false);
    expect(
      violatesForeignKey(
        broken({ code: '23505', constraint: 'runs_rulebook_fk' }),
        'runs_rulebook_fk',
      ),
    ).toBe(false);
    expect(violatesForeignKey(new Error('x'), 'runs_rulebook_fk')).toBe(false);
  });
});

describe('the reason a service gives', () => {
  it('is the message inside its JSON, as a sentence', () => {
    expect(
      serviceReason(
        JSON.stringify({
          error: { message: 'Requested entity was not found' },
        }),
      ),
    ).toBe('Requested entity was not found.');
  });

  it('is its own first line when it is not JSON', () => {
    expect(serviceReason('Quota exceeded!\n  at fetch')).toBe(
      'Quota exceeded!',
    );
  });

  it('is nothing when it says nothing', () => {
    expect(serviceReason(null)).toBeNull();
    expect(serviceReason('  ')).toBeNull();
  });
});
