import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { REFERENCE } from '../reference';
import { Button, Card } from '../components/ui';

export function QuickReference() {
  return (
    <Card title="Quick-reference sheet" actions={<span className="no-print"><Button onClick={() => window.print()}>Print</Button></span>}>
      <div className="prose-ref text-sm">
        <Markdown remarkPlugins={[remarkGfm]}>{REFERENCE.quickRef.replace(/^## 3\. Quick-reference summary/, '')}</Markdown>
      </div>
      <p className="mt-2 text-xs text-slate-500">Limits marked ⚠PH come from the Standards data you enter. Clause numbers may change between editions.</p>
    </Card>
  );
}
