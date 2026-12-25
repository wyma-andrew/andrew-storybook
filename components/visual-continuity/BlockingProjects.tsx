"use client";

import { useState } from "react";
import Link from "next/link";
import { Box, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@geckoui/geckoui";
import { MiniButton } from "@/components/ui/Button";
import { Wrap } from "@/components/ui/Layout";
import { SkeletonStoryGrid } from "@/components/ui/Skeleton";
import { useRead, useWrite } from "@/lib/spoosh";

export function BlockingProjects({ lab = false }: { lab?: boolean } = {}) {
  const basePath = lab ? "/labs/visual-continuity" : "/visual-continuity";
  const projectsPath = lab ? "3d-blocking/projects" : "visual-continuity/projects";
  const noun = lab ? "project" : "story";
  const { data, loading, error } = useRead((api) => api(projectsPath).GET());
  const { trigger: remove, loading: deleting } = useWrite((api) => api(lab ? "3d-blocking/projects/:id" : "visual-continuity/projects/:id").DELETE());
  const [deleteError, setDeleteError] = useState("");

  function confirmDelete(project: NonNullable<typeof data>[number]) {
    ConfirmDialog.show({
      title: `Delete "${project.name}"?`,
      content: `This permanently deletes the ${noun}, including its script, assets, shots and uploaded images.`,
      confirmButtonLabel: "Delete",
      cancelButtonLabel: "Cancel",
      onConfirm: async ({ dismiss }) => {
        setDeleteError("");
        const result = await remove({ params: { id: project.id }, invalidate: [projectsPath, `${projectsPath}/${project.id}`] });
        if (result.error) setDeleteError(result.error.error);
        else if (result.data?.cleanupError) setDeleteError("Deleted, but some uploaded images could not be removed.");
        dismiss();
      },
    });
  }

  return (
    <Wrap wide>
      <div className="mb-5 flex items-baseline gap-2.5">
        <h1 className="text-xl font-semibold">{lab ? "Lab Projects" : "Your Buddha Stories"}</h1>
        <span className="text-[13px] text-fg-3">
          {data?.length ?? 0} {lab ? "projects" : "stories"}
        </span>
      </div>

      {error && <p className="mb-4 text-danger" role="alert">Couldn&apos;t load {lab ? "projects" : "stories"}: {error.error}</p>}
      {deleteError && <p className="mb-4 text-danger" role="alert">{deleteError}</p>}

      {loading && !data ? (
        <SkeletonStoryGrid label={lab ? "Loading projects" : "Loading stories"} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(280px,1fr))]">
          {data?.map((project) => (
            <div key={project.id} className="flex flex-col overflow-hidden rounded-xl border border-line bg-panel-2 hover:border-line-2">
              <Link href={`${basePath}/${project.id}`} className="flex-1 text-fg no-underline">
                <div className="grid h-[130px] place-items-center border-b border-line bg-gradient-to-br from-thumb-from to-thumb-to">
                  <Box size={34} strokeWidth={1.5} className="text-accent" />
                </div>
                <h3 className="line-clamp-2 px-4 pt-3.5 pb-3 text-[15px] font-semibold">{project.name}</h3>
              </Link>
              <div className="mx-4 flex items-center justify-between border-t border-line py-2 text-[11.5px] text-fg-3">
                <span>Updated {new Date(project.updated_at).toLocaleDateString()}</span>
                <MiniButton ghost disabled={deleting} aria-label={`Delete ${project.name}`} title="Delete" onClick={() => confirmDelete(project)}>
                  <Trash2 size={14} />
                </MiniButton>
              </div>
            </div>
          ))}

          <Link
            href={`${basePath}/new`}
            className="flex min-h-[216px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-2 text-fg-3 no-underline hover:border-fg-3 hover:text-fg-2"
          >
            <div className="grid h-10 w-10 place-items-center rounded-full border border-line-2">
              <Plus size={22} />
            </div>
            {lab ? "Create Project" : "Create Story"}
          </Link>
        </div>
      )}
    </Wrap>
  );
}
