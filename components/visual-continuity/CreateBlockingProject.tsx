"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Input } from "@geckoui/geckoui";
import { Button, LinkButton, LoadingButton } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Body, Crumb, TopBar, Wrap } from "@/components/ui/Layout";
import { useWrite } from "@/lib/spoosh";

export function CreateBlockingProject({ lab = false }: { lab?: boolean }) {
  const basePath = lab ? "/labs/visual-continuity" : "/visual-continuity";
  const heading = lab ? "Create Project" : "Create Story";
  const router = useRouter();
  const { trigger, loading } = useWrite((api) => api(lab ? "3d-blocking/projects" : "visual-continuity/projects").POST());
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  async function create(palace = false) {
    const title = name.trim();
    if (!title && !palace) return;
    setError("");
    const result = await trigger({ body: palace ? { name: title || "Palace Dialogue PoC", template: "palace-dialogue" } : { name: title } });
    if (result.data) router.push(`${basePath}/${result.data.id}`);
    else setError(result.error?.error ?? "Could not create it. Try again.");
  }

  return (
    <>
      <TopBar>
        <Crumb>
          <Link href={basePath}>{lab ? "Visual Continuity Lab" : "Buddha Stories"}</Link> / <span className="text-fg">{heading}</span>
        </Crumb>
      </TopBar>

      <Body>
        <Wrap>
          <h1 className="mb-6 text-[18px] font-semibold">{heading}</h1>

          <Field label={lab ? "Project name" : "Story title"}>
            <Input autoFocus value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="e.g. The Poor Young Man" />
          </Field>
          {error && <p className="mb-4 text-sm text-danger" role="alert">{error}</p>}

          <div className="mt-2 flex flex-wrap gap-2.5">
            <LoadingButton variant="primary" onClick={() => void create()} loading={loading} disabled={!name.trim()}>
              {lab ? "Create project" : "Create story"}
            </LoadingButton>
            {lab && (
              <Button variant="secondary" disabled={loading} onClick={() => void create(true)}>
                Palace Dialogue PoC
              </Button>
            )}
            <LinkButton variant="secondary" href={basePath}>
              Cancel
            </LinkButton>
          </div>
        </Wrap>
      </Body>
    </>
  );
}
