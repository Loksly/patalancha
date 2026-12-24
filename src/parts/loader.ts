/** Fetches parts of the game once each, and remembers the ones that have arrived. */
export function createLoader<T extends object>(files: { [K in keyof T]: () => Promise<T[K]> }, pause = 700) {
  const arrived: Partial<T> = {};
  const pending: { [K in keyof T]?: Promise<T[K]> } = {};
  const fetch = async <K extends keyof T>(name: K): Promise<T[K]> => {
    try {
      return await files[name]();
    } catch {
      // A blip on the line: one more try before giving up.
      await new Promise((done) => setTimeout(done, pause));
      return files[name]();
    }
  };
  return {
    get: <K extends keyof T>(name: K): T[K] | undefined => arrived[name],
    load<K extends keyof T>(name: K): Promise<T[K]> {
      return (pending[name] ??= fetch(name).then(
        (part) => (arrived[name] = part),
        // Not remembered: whoever asks next tries again.
        (error: unknown) => { delete pending[name]; throw error; },
      )) as Promise<T[K]>;
    },
  };
}
