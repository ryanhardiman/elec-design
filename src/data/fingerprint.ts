// Short, stable fingerprint of a table's values (to notice when data changes).
import type { Row } from './types';

export function hashRows(rows: Row[]): string {
  const s = JSON.stringify(rows);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
