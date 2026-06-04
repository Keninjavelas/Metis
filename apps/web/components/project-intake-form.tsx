"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { startTransition, useState } from "react";

import { createProject } from "@/lib/api";

import { Badge, Button, Input, Textarea } from "./ui";

const defaultRequirements =
  "Build a PCI-compliant digital payments platform serving 5 million users on AWS with 99.95% uptime, real-time fraud monitoring, dispute handling, operational dashboards, and a partner API for merchants.";

export function ProjectIntakeForm() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("Digital Payments Platform");
  const [description, setDescription] = useState("Example enterprise solution brief for MVP validation.");
  const [requirements, setRequirements] = useState(defaultRequirements);
  const [frameworks, setFrameworks] = useState("PCI DSS,SOC2");
  const [file, setFile] = useState<File | null>(null);

  const mutation = useMutation({
    mutationFn: createProject,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
      ]);
    },
  });

  return (
    <section className="panel p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="eyebrow">New Project</p>
          <h2 className="section-title mt-2">Create a brief and kick off the workflow.</h2>
        </div>
        <Badge tone="olive">Text, PDF, DOCX, MD</Badge>
      </div>

      <form
        className="mt-6 grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          startTransition(() => {
            mutation.mutate({
              name,
              description,
              requirementsText: requirements,
              frameworks,
              file,
            });
          });
        }}
      >
        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Project name" />
        <Input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Short description" />
        <Textarea
          value={requirements}
          onChange={(event) => setRequirements(event.target.value)}
          placeholder="Paste the business requirement here..."
        />
        <Input value={frameworks} onChange={(event) => setFrameworks(event.target.value)} placeholder="PCI DSS,SOC2" />
        <Input
          type="file"
          accept=".txt,.md,.pdf,.docx"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Creating project..." : "Create project"}
        </Button>
        {mutation.isSuccess && <p className="text-sm text-olive">Project created. Open it to run the pipeline.</p>}
        {mutation.isError && (
          <p className="text-sm text-red-700">
            {(mutation.error as Error).message || "Project creation failed."}
          </p>
        )}
      </form>
    </section>
  );
}
