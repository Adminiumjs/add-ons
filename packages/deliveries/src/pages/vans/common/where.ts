/** Where these pages and their neighbours live in the dashboard, and what an address says after it. */
import { useNavigate, useParams } from '../../shared/host.ts';

const at = (ref: string, ...parts: readonly string[]): string => [`/add-ons/deliveries/deliveries-${ref}`, ...parts.map(encodeURIComponent)].join('/');
export const vansPath = (): string => at('vans');
export const vanPath = (id: string): string => at('vans', id);
export const setupPath = (step?: string): string => (step === undefined ? at('setup') : at('setup', step));
export const importPath = (): string => at('import');
export const roundPath = (id: string): string => at('round', id);
export const dayPath = (day?: string): string => (day === undefined ? at('day') : at('day', day));

/** `/add-ons/deliveries/deliveries-vans/12` is `['12']`. */
export function useWhere(): readonly string[] {
  const rest = useParams({ strict: false })['_splat'] ?? '';
  return rest.split('/').slice(1).filter((part) => part !== '').map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });
}
export function useGo(): (to: string, replace?: boolean) => void {
  const navigate = useNavigate();
  return (to, replace = false) => void navigate({ to, ...(replace ? { replace: true } : {}) });
}
