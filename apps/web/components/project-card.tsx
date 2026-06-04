import { ProjectRead } from "@/lib/types";

import { Badge, LinkButton } from "./ui";

export function ProjectCard({
  project,
  onSelect,
}: {
  project: ProjectRead;
  onSelect: () => void;
}) {
  const latestRun = project.workflow_runs[0];

  return (
    <div className="rounded-[28px] border border-ink/10 bg-white/75 p-5 transition hover:-translate-y-0.5 hover:bg-white">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="font-display text-2xl text-ink">{project.name}</h3>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">{project.description || project.source_text.slice(0, 180)}</p>
        </div>
        <div className="flex items-center gap-2">
          {project.frameworks.map((framework) => (
            <Badge key={framework}>{framework}</Badge>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-sm text-slate-500">
        <span>{project.workflow_runs.length} workflow runs</span>
        <span>{latestRun ? `Latest status: ${latestRun.status}` : "No runs yet"}</span>
      </div>

      <div className="mt-5">
        <LinkButton href={`/projects/${project.id}`} className="mr-3">
          View Project
        </LinkButton>
        <button onClick={onSelect} className="text-sm font-semibold text-ember">
          Pin in workspace
        </button>
      </div>
    </div>
  );
}
