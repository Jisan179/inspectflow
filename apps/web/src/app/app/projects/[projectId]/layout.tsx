"use client";

import { useParams } from "next/navigation";
import useSWR from "swr";
import { ErrorState, Loading } from "@/components/ui";
import { ProjectContext } from "@/lib/project-context";
import type { Project } from "@/lib/types";

export default function ProjectLayout({ children }: { children: React.ReactNode }) {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project, error, mutate } = useSWR<Project>("/projects/" + projectId);

  if (error) return <ErrorState
    error={error.status === 404 ? new Error("Project not found, or you are not a member of it.") : error}
    retry={() => void mutate()} />;
  if (!project) return <Loading />;

  return <ProjectContext.Provider value={{ project, role: project.myRole, reload: () => void mutate() }}>
    {children}
  </ProjectContext.Provider>;
}
