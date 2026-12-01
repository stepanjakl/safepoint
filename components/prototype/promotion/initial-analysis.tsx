import type { ProcessAnalysis } from '@/lib/shell/model';

export function InitialAnalysis({ analysis }: { analysis: ProcessAnalysis }) {
  return (
    <div className="control-face surface-recessed rounded-shell text-body px-5 py-4 leading-relaxed">
      <p className="text-primary">{analysis.summary}</p>
      <ul className="border-recessed-ring text-muted text-dense mt-3 grid gap-1.5 border-t pt-3">
        {analysis.observations.map((observation) => (
          <li
            key={observation}
            className="before:bg-rule-default relative pl-3.5 before:absolute before:top-[0.65em] before:left-0 before:h-px before:w-1.5 before:content-['']"
          >
            {observation}
          </li>
        ))}
      </ul>
      <p className="text-muted text-meta mt-3">
        Placeholder. The engine does not yet publish the analysis it ran.
      </p>
    </div>
  );
}
