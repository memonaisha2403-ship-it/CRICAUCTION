interface MinimalResponse {
  setHeader(name: string, value: string): void;
  status(code: number): { json(body: unknown): void };
}

export default function handler(_req: unknown, res: MinimalResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    nowMs: Date.now(),
    iso: new Date().toISOString(),
  });
}
