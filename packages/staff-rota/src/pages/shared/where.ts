/** What the address says after a screen's own part: `/add-ons/staff-rota/staff-rota-week/publish/12` is `['publish', '12']`. */
import { useParams } from './host.ts';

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
