// Deklarasi minimal agar `tsc` (tanpa bun-types global) dapat memeriksa tests/healio.test.ts.
declare module 'bun:test' {
  export function describe(name: string, fn: () => void): void;
  export function test(name: string, fn: () => void | Promise<void>, timeoutMs?: number): void;
  export function afterAll(fn: () => void | Promise<void>): void;
}
