/** The address of the sculpting worker, filled in by the build (see vite.config.ts). */
declare module 'virtual:sculpt-worker' {
  const url: string;
  export default url;
}
