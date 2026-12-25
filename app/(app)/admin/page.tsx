"use client";

import { useState } from "react";
import Link from "next/link";
import { ConfirmDialog, Input, Switch, toast } from "@geckoui/geckoui";
import { Trash2, UserPlus } from "lucide-react";
import { AdminBlock } from "@/components/ui/AdminBlock";
import { Button, LoadingButton } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Body, Crumb, TopBar, Wrap } from "@/components/ui/Layout";
import { Skeleton } from "@/components/ui/Skeleton";
import { AccentTag, Tag } from "@/components/ui/Tag";
import { FEATURE_KEYS, FEATURE_LABELS, NO_FEATURES, type UserFeatures } from "@/lib/constants/features";
import { useRead, useWrite } from "@/lib/spoosh";
import type { AdminUser } from "@/lib/api/types";

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function formatLastSignIn(value: string | null) {
  if (!value) return "Never";
  const days = Math.max(0, Math.round((new Date().setHours(0, 0, 0, 0) - new Date(value).setHours(0, 0, 0, 0)) / 86_400_000));
  if (days >= 7) return formatDate(value);
  return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(-days, "day");
}

export default function AdminPage() {
  const [creating, setCreating] = useState(false);
  const { data: me } = useRead((api) => api("auth/me").GET());
  const { data: users, loading } = useRead((api) => api("admin/users").GET());

  return (
    <>
      <TopBar>
        <Crumb>
          <Link href="/stories">Stories</Link> / <span className="text-fg">Users</span>
        </Crumb>
      </TopBar>

      <Body>
        <Wrap wide>
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-[640px]">
              <h1 className="flex items-center gap-2.5 text-[18px] font-semibold">
                Users {!!users?.length && <Tag>{users.length}</Tag>}
              </h1>
              <p className="mt-1 text-[13px] text-fg-3">
                Create accounts and choose which features each one can use. A feature that is off is refused by the
                database, not only hidden.
              </p>
            </div>
            {!creating && (
              <Button variant="primary" onClick={() => setCreating(true)}>
                <UserPlus size={15} /> Create account
              </Button>
            )}
          </div>

          <CreateAccount open={creating} onClose={() => setCreating(false)} />

          {loading && !users ? (
            <div role="status" aria-label="Loading users">
              <Skeleton className="mb-2 h-12 w-full" />
              <Skeleton className="mb-2 h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : (
            <section className="overflow-hidden rounded-[10px] border border-line bg-panel-2">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] border-collapse text-[13px]">
                  <thead className="border-b border-line bg-panel-3 text-left text-[11px] text-fg-2">
                    <tr>
                      <th scope="col" className="border-r border-line px-4 py-2.5 font-medium">
                        User
                      </th>
                      {FEATURE_KEYS.map((key) => (
                        <th key={key} scope="col" className="whitespace-nowrap px-3 py-2.5 text-center font-medium">
                          {FEATURE_LABELS[key]}
                        </th>
                      ))}
                      <th scope="col" className="border-x border-line px-4 py-2.5 text-center font-medium">
                        Admin
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-medium">
                        Last sign-in
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {users?.map((user) => (
                      <UserRow key={user.id} user={user} isSelf={user.id === me?.id} />
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </Wrap>
      </Body>
    </>
  );
}

function UserRow({ user, isSelf }: { user: AdminUser; isSelf: boolean }) {
  const { trigger: updateUser } = useWrite((api) => api("admin/users/:id").PATCH());
  const { trigger: deleteUser } = useWrite((api) => api("admin/users/:id").DELETE());

  async function patch(body: { isAdmin?: boolean; features?: Partial<UserFeatures> }, next: Partial<AdminUser>) {
    const { error } = await updateUser({
      params: { id: user.id },
      body,
      // The row the switch lives in comes from this read, and the signed-in
      // user's own nav is driven by auth/me — flipping your own access has to
      // refresh both.
      invalidate: ["admin/users", "auth/me"],
      optimistic: (cache) =>
        cache("admin/users").set((current: AdminUser[]) =>
          current.map((row) => (row.id === user.id ? { ...row, ...next } : row))
        ),
    });
    if (error) toast.error(error.error);
  }

  function confirmDelete() {
    ConfirmDialog.show({
      title: `Delete ${user.email}?`,
      content:
        "The account and everything it owns is removed — stories, chapters, recap and Translate projects, and the uploaded video and rendered files behind them. This cannot be undone.",
      confirmButtonLabel: "Delete account",
      cancelButtonLabel: "Cancel",
      onConfirm: async ({ dismiss }) => {
        const { error } = await deleteUser({ params: { id: user.id } });
        dismiss();
        if (error) toast.error(error.error);
        else toast.info(`${user.email} deleted.`);
      },
    });
  }

  return (
    <tr className="border-t border-line transition-colors first:border-t-0 hover:bg-hover">
      <td className="border-r border-line px-4 py-3">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-avatar-from to-avatar-to text-xs font-semibold text-fg"
          >
            {user.email.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-medium">{user.email}</span>
              {isSelf && <AccentTag className="!px-2 !py-0">You</AccentTag>}
            </div>
            <div className="mt-0.5 text-[11.5px] text-fg-2">Created {formatDate(user.createdAt)}</div>
          </div>
        </div>
      </td>
      {FEATURE_KEYS.map((key) => (
        <td key={key} className="px-3 py-3 text-center">
          <Switch
            size="sm"
            checked={user.features[key]}
            onChange={(checked) =>
              patch({ features: { [key]: checked } }, { features: { ...user.features, [key]: checked } })
            }
            aria-label={`${FEATURE_LABELS[key]} for ${user.email}`}
          />
        </td>
      ))}
      <td className="border-x border-line px-4 py-3 text-center">
        <Switch
          size="sm"
          checked={user.isAdmin}
          onChange={(checked) => patch({ isAdmin: checked }, { isAdmin: checked })}
          disabled={isSelf}
          aria-label={`Admin for ${user.email}`}
        />
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-fg-2">
        <span
          className="inline-block first-letter:uppercase"
          title={user.lastSignInAt ? new Date(user.lastSignInAt).toLocaleString() : undefined}
        >
          {formatLastSignIn(user.lastSignInAt)}
        </span>
      </td>
      <td className="px-4 py-3 text-right">
        {!isSelf && (
          <Button
            variant="ghost"
            size="sm"
            onClick={confirmDelete}
            aria-label={`Delete ${user.email}`}
            className="!text-fg-2 hover:!bg-danger-hover hover:!text-danger focus-visible:!text-danger"
          >
            <Trash2 size={14} />
          </Button>
        )}
      </td>
    </tr>
  );
}

function CreateAccount({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [features, setFeatures] = useState<UserFeatures>(NO_FEATURES);
  const { trigger: createUser, loading, error } = useWrite((api) => api("admin/users").POST());

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const { error } = await createUser({ body: { email, password, features } });
    if (error) return;
    setEmail("");
    setPassword("");
    setFeatures(NO_FEATURES);
    onClose();
    toast.info("Account created. Give the person their password — there is no invite email.");
  }

  if (!open) return null;

  return (
    <AdminBlock title="Create account" className="mb-5.5">
      <form onSubmit={handleSubmit}>
        {error && <div className="mb-2.5 text-[13px] text-danger">{error.error}</div>}
        <Field label="Email">
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" hint="Set it here and pass it on — there is no sign-up page and no invite email.">
          <Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <div className="mb-[18px] max-w-[560px]">
          {FEATURE_KEYS.map((key) => (
            <label key={key} className="flex items-center justify-between gap-3 py-1.5 text-[13px]">
              <span>{FEATURE_LABELS[key]}</span>
              <Switch
                size="sm"
                checked={features[key]}
                onChange={(checked) => setFeatures((current) => ({ ...current, [key]: checked }))}
              />
            </label>
          ))}
        </div>
        <div className="flex gap-2">
          <LoadingButton variant="primary" type="submit" loading={loading}>
            Create account
          </LoadingButton>
          <Button type="button" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </AdminBlock>
  );
}
