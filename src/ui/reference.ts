// Splits docs/calculations-reference.md into library entries – one source for the library and tests.
import raw from '../../docs/calculations-reference.md?raw';

export interface RefEntry {
  id: string;
  title: string;
  body: string;
}

function parse(md: string) {
  const parts = md.split(/<a id="([^"]+)"><\/a>\s*\n/);
  const intro = parts[0];
  const entries: RefEntry[] = [];
  let quickRef = '';
  let fullDesign = '';
  for (let i = 1; i < parts.length; i += 2) {
    const id = parts[i];
    let body = parts[i + 1];
    // The last calculation is followed by §3 quick reference, §4 full design, §5 usage.
    const s3 = body.indexOf('\n## 3. ');
    if (s3 >= 0) {
      const rest = body.slice(s3);
      body = body.slice(0, s3);
      const s4 = rest.indexOf('\n## 4. ');
      const s5 = rest.indexOf('\n## 5. ');
      quickRef = rest.slice(0, s4 >= 0 ? s4 : undefined);
      fullDesign = s4 >= 0 ? rest.slice(s4, s5 >= 0 ? s5 : undefined) : '';
    }
    body = body.replace(/\n---\s*$/, '').trim();
    const m = body.match(/^###\s+[\d.]+\s+(.+?)\s+—\s+`[^`]+`/);
    entries.push({ id, title: m ? m[1] : id, body });
  }
  return { intro, entries, quickRef: quickRef.trim(), fullDesign: fullDesign.trim() };
}

export const REFERENCE = parse(raw);
export const refEntry = (id: string) => REFERENCE.entries.find((e) => e.id === id);
