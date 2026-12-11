import { registerOTel } from '@vercel/otel';

export async function register() {
  const serviceName = process.env.VERCEL_PROJECT_NAME;
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { PgInstrumentation } =
      await import('@opentelemetry/instrumentation-pg');
    registerOTel({
      serviceName,
      instrumentations: ['auto', new PgInstrumentation()],
    });
    const { registerTelemetry } = await import('ai');
    const { OpenTelemetry } = await import('@ai-sdk/otel');
    registerTelemetry(new OpenTelemetry());

    const { getWorld } = await import('workflow/runtime');
    await (await getWorld()).start?.();
    if (process.env.NODE_ENV === 'development') {
      const { provideLocalModels } =
        await import('@/lib/engine/model-provider');
      const { claudeCli } = await import('@/server/models/claude-cli');
      provideLocalModels((id) => claudeCli(id) as never);
    }
  } else {
    registerOTel({ serviceName });
  }
}
