export function readPreparacionHttpConfig(env: NodeJS.ProcessEnv = process.env): { port: number; host: string } {
  const value = env.PREPARACION_PORT ?? '';
  const minimum = env.NODE_ENV === 'test' ? 0 : 1;
  if (!/^\d+$/.test(value) || Number(value) < minimum || Number(value) > 65535) throw new Error('Invalid PREPARACION_PORT');
  const host = env.PREPARACION_HOST ?? '127.0.0.1';
  if (!host.trim() || /[\s/]/.test(host)) throw new Error('Invalid PREPARACION_HOST');
  return { port: Number(value), host };
}
