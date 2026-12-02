import { Composio } from '@composio/core';
import { z } from 'zod';

const GOOGLESHEETS_TOOLKIT_VERSION = '20261001_00';

export const SHEET_ENV = [
  'COMPOSIO_API_KEY',
  'COMPOSIO_USER_ID',
  'COMPOSIO_GOOGLESHEETS_ACCOUNT_ID',
  'GOOGLE_SHEETS_SPREADSHEET_ID',
] as const;

const valueRangeSchema = z.object({
  range: z.string(),
  values: z.array(z.array(z.unknown())).optional(),
});
const batchGetSchema = z.object({
  spreadsheetId: z.string(),
  valueRanges: z.array(valueRangeSchema),
});
const infoSchema = z.object({
  properties: z
    .object({ title: z.string(), timeZone: z.string(), locale: z.string() })
    .partial()
    .optional(),
  sheets: z
    .array(
      z.object({
        properties: z.object({
          sheetId: z.number(),
          title: z.string(),
          gridProperties: z
            .object({ rowCount: z.number(), columnCount: z.number() })
            .partial()
            .optional(),
        }),
      }),
    )
    .optional(),
});

const sheetRequestSchema = z.object({
  tool: z.string(),
  toolkitVersion: z.string(),
  arguments: z.record(z.string(), z.unknown()),
  durationMs: z.number(),
  successful: z.boolean(),
  error: z.string().nullable(),
});

export type SheetRequestRecord = z.infer<typeof sheetRequestSchema>;

export const sheetReadSchema = z.object({
  readAt: z.string(),
  connection: z.object({ userId: z.string(), connectedAccountId: z.string() }),
  spreadsheet: z.object({
    id: z.string(),
    url: z.string(),
    title: z.string().nullable(),
    timeZone: z.string().nullable(),
    locale: z.string().nullable(),
    tabIds: z.record(z.string(), z.number()),
  }),
  tabs: z.array(z.string()),
  requests: z.array(sheetRequestSchema),
  valueRanges: z.array(valueRangeSchema),
});

export type SheetRead = z.infer<typeof sheetReadSchema>;

function columnLetters(count: number) {
  let letters = '';
  for (let n = count; n > 0; n = Math.floor((n - 1) / 26))
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return letters;
}

const wholeTabRange = (
  tab: string,
  grid: { rowCount?: number; columnCount?: number } | undefined,
) =>
  `'${tab.replaceAll("'", "''")}'!A1:${columnLetters(Math.max(1, grid?.columnCount ?? 26))}${Math.max(1, grid?.rowCount ?? 1000)}`;

const rangeTab = (range: string) =>
  range
    .slice(0, range.lastIndexOf('!'))
    .replace(/^'(.*)'$/, '$1')
    .replaceAll("''", "'");

export function tabValues(read: SheetRead, tab: string): unknown[][] {
  return (
    read.valueRanges.find((range) => rangeTab(range.range) === tab)?.values ??
    []
  );
}

export function missingSheetEnv(): string[] {
  return SHEET_ENV.filter((name) => !process.env[name]);
}

function connect() {
  const missing = missingSheetEnv();
  if (missing.length)
    throw new Error(`Missing environment variables: ${missing.join(', ')}.`);
  const env = Object.fromEntries(
    SHEET_ENV.map((name) => [name, process.env[name]!]),
  ) as Record<(typeof SHEET_ENV)[number], string>;
  const composio = new Composio({
    apiKey: env.COMPOSIO_API_KEY,
    toolkitVersions: { googlesheets: GOOGLESHEETS_TOOLKIT_VERSION },
  });
  const call = async (tool: string, args: Record<string, unknown>) => {
    const started = performance.now();
    try {
      const result = await composio.tools.execute(tool, {
        userId: env.COMPOSIO_USER_ID,
        connectedAccountId: env.COMPOSIO_GOOGLESHEETS_ACCOUNT_ID,
        arguments: args,
      });
      return {
        record: {
          tool,
          toolkitVersion: GOOGLESHEETS_TOOLKIT_VERSION,
          arguments: args,
          durationMs: Math.round(performance.now() - started),
          successful: result.successful,
          error: result.successful
            ? null
            : redact(errorText(result.error), env.COMPOSIO_API_KEY),
        },
        data: result.data as unknown,
      };
    } catch (error) {
      return {
        record: {
          tool,
          toolkitVersion: GOOGLESHEETS_TOOLKIT_VERSION,
          arguments: args,
          durationMs: Math.round(performance.now() - started),
          successful: false,
          error: redact(
            error instanceof Error ? error.message : String(error),
            env.COMPOSIO_API_KEY,
          ),
        },
        data: null,
      };
    }
  };
  return { env, call };
}

const INFO_FIELDS =
  'properties.title,properties.timeZone,properties.locale,sheets.properties.sheetId,sheets.properties.title,sheets.properties.gridProperties';

export async function readWholeSheet(): Promise<SheetRead> {
  const { env, call } = connect();
  const readAt = new Date().toISOString();
  const info = await call('GOOGLESHEETS_GET_SPREADSHEET_INFO', {
    spreadsheet_id: env.GOOGLE_SHEETS_SPREADSHEET_ID,
    fields: INFO_FIELDS,
  });
  const parsedInfo = infoSchema.safeParse(info.data);
  const sheets = parsedInfo.success ? (parsedInfo.data.sheets ?? []) : [];
  const tabs = sheets.map(({ properties }) => properties.title);
  const values = tabs.length
    ? await call('GOOGLESHEETS_BATCH_GET', {
        spreadsheet_id: env.GOOGLE_SHEETS_SPREADSHEET_ID,
        ranges: sheets.map(({ properties }) =>
          wholeTabRange(properties.title, properties.gridProperties),
        ),
        valueRenderOption: 'UNFORMATTED_VALUE',
        dateTimeRenderOption: 'SERIAL_NUMBER',
      })
    : {
        record: {
          tool: 'GOOGLESHEETS_BATCH_GET',
          toolkitVersion: GOOGLESHEETS_TOOLKIT_VERSION,
          arguments: {},
          durationMs: 0,
          successful: false,
          error: 'Not sent: no tabs were discovered.',
        },
        data: null,
      };

  const parsedValues = batchGetSchema.safeParse(values.data);
  if (values.record.successful && !parsedValues.success)
    values.record = {
      ...values.record,
      successful: false,
      error: 'Response did not have the expected shape (valueRanges).',
    };

  return {
    readAt,
    connection: {
      userId: env.COMPOSIO_USER_ID,
      connectedAccountId: env.COMPOSIO_GOOGLESHEETS_ACCOUNT_ID,
    },
    spreadsheet: {
      id: env.GOOGLE_SHEETS_SPREADSHEET_ID,
      url: `https://docs.google.com/spreadsheets/d/${env.GOOGLE_SHEETS_SPREADSHEET_ID}/edit`,
      title: parsedInfo.success
        ? (parsedInfo.data.properties?.title ?? null)
        : null,
      timeZone: parsedInfo.success
        ? (parsedInfo.data.properties?.timeZone ?? null)
        : null,
      locale: parsedInfo.success
        ? (parsedInfo.data.properties?.locale ?? null)
        : null,
      tabIds: Object.fromEntries(
        (parsedInfo.success ? (parsedInfo.data.sheets ?? []) : []).map(
          ({ properties }) => [properties.title, properties.sheetId],
        ),
      ),
    },
    tabs,
    requests: [info.record, values.record],
    valueRanges: parsedValues.success ? parsedValues.data.valueRanges : [],
  };
}

export const READS_SPENT =
  'Google Sheets allows only so many reads a minute, and they are used up for now. Try again in a minute.';

export function errorText(raw: unknown): string {
  const text = String(raw ?? 'Unknown error');
  let message = text;
  try {
    const body = JSON.parse(text) as {
      error?: { message?: unknown; code?: unknown; status?: unknown } | string;
      message?: unknown;
    };
    const error = typeof body.error === 'object' ? body.error : undefined;
    if (error?.code === 429 || error?.status === 'RESOURCE_EXHAUSTED')
      return READS_SPENT;
    const said = error ? error.message : body.message;
    if (typeof said === 'string' && said.trim()) message = said.trim();
  } catch {}
  return /quota exceeded .*per minute/i.test(message) ? READS_SPENT : message;
}

function succeeded(result: { record: SheetRequestRecord; data: unknown }) {
  if (!result.record.successful)
    throw new Error(result.record.error ?? `${result.record.tool} failed.`);
  return result.data;
}

export async function readTab(tab: string): Promise<unknown[][] | null> {
  const { env, call } = connect();
  const info = infoSchema.parse(
    succeeded(
      await call('GOOGLESHEETS_GET_SPREADSHEET_INFO', {
        spreadsheet_id: env.GOOGLE_SHEETS_SPREADSHEET_ID,
        fields: INFO_FIELDS,
      }),
    ),
  );
  const sheet = info.sheets?.find(({ properties }) => properties.title === tab);
  if (!sheet) return null;
  const values = batchGetSchema.parse(
    succeeded(
      await call('GOOGLESHEETS_BATCH_GET', {
        spreadsheet_id: env.GOOGLE_SHEETS_SPREADSHEET_ID,
        ranges: [wholeTabRange(tab, sheet.properties.gridProperties)],
        valueRenderOption: 'UNFORMATTED_VALUE',
        dateTimeRenderOption: 'SERIAL_NUMBER',
      }),
    ),
  );
  return values.valueRanges[0]?.values ?? [];
}

export async function addTab(tab: string): Promise<void> {
  const { env, call } = connect();
  succeeded(
    await call('GOOGLESHEETS_ADD_SHEET', {
      spreadsheet_id: env.GOOGLE_SHEETS_SPREADSHEET_ID,
      title: tab,
      force_unique: false,
    }),
  );
}

export async function writeRange(
  tab: string,
  range: string,
  values: unknown[][],
): Promise<void> {
  const { env, call } = connect();
  succeeded(
    await call('GOOGLESHEETS_VALUES_UPDATE', {
      spreadsheet_id: env.GOOGLE_SHEETS_SPREADSHEET_ID,
      range: `'${tab.replaceAll("'", "''")}'!${range}`,
      value_input_option: 'RAW',
      values,
    }),
  );
}

function redact(text: string, key: string) {
  return key ? text.replaceAll(key, '[redacted]') : text;
}
