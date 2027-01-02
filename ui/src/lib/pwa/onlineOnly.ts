import { useConnectivityStore } from '@/lib/pwa/connectivity';

/**
 * Mutation options for a write that must run now or not at all. By default TanStack Query holds
 * a mutation made offline and runs it on reconnect, long after the person left the page.
 */
export function onlineOnly<Input, Output>(run: (input: Input) => Promise<Output>) {
  return {
    networkMode: 'always' as const,
    mutationFn: async (input: Input): Promise<Output> => {
      if (!navigator.onLine || useConnectivityStore.getState().status === 'offline') {
        throw new Error('You are offline. Nothing was saved.');
      }
      return run(input);
    },
  };
}
