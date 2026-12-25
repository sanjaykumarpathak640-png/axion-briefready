"use client";

import { useRef, useState } from "react";
import { Download, FilePlus2, FolderOpen, Pencil, Trash2, Upload, X } from "lucide-react";
import { triggerFileDownload, validateImportedProjectJson } from "@/lib/brief-builder";
import type { BriefProject } from "@/lib/types";
import { ConfirmDialog } from "./ConfirmDialog";
import { useToast } from "./ToastProvider";

interface WorkspaceSidebarProps {
  projects: BriefProject[];
  activeId: string | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelect: (id: string) => void;
  onCreateNew: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onImportProjects: (incoming: BriefProject[]) => void;
}

export function WorkspaceSidebar({
  projects,
  activeId,
  mobileOpen,
  onCloseMobile,
  onSelect,
  onCreateNew,
  onRename,
  onDelete,
  onImportProjects,
}: WorkspaceSidebarProps) {
  const { notify } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<BriefProject | null>(null);
  const [pendingImport, setPendingImport] = useState<BriefProject[] | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const raw = await file.text();
      const result = validateImportedProjectJson(raw);
      if (!result.ok) {
        notify(result.error, "error");
        return;
      }
      setPendingImport(result.projects);
    } catch {
      notify("Could not read the selected JSON file.", "error");
    }
  }

  function exportAllJson() {
    triggerFileDownload(
      "briefready-workspace.json",
      JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), projects }, null, 2),
      "application/json"
    );
    notify(`Exported ${projects.length} project(s) as JSON.`, "success");
  }

  const content = (
    <div className="flex h-full flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="br-kicker">Workspace</p>
          <h2 className="font-display text-[1.35rem] leading-tight">
            Projects ({projects.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close project drawer"
          className="btn-quiet p-1.5 lg:hidden"
        >
          <X className="h-4.5 w-4.5" />
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          onCreateNew();
          onCloseMobile();
        }}
        className="btn-primary w-full px-3.5 py-2 text-[13.5px]"
      >
        <FilePlus2 className="h-4 w-4" />
        New brief project
      </button>

      <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
        {projects.map((p) => {
          const active = p.id === activeId;
          const isRenaming = renamingId === p.id;
          return (
            <div
              key={p.id}
              className="rounded-[10px] border p-3 transition-colors"
              style={{
                borderColor: active ? "var(--t-accent)" : "var(--t-line)",
                background: active ? "var(--t-accent-soft)" : "var(--t-paper)",
              }}
            >
              {isRenaming ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (renameVal.trim()) onRename(p.id, renameVal.trim());
                    setRenamingId(null);
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    value={renameVal}
                    onChange={(e) => setRenameVal(e.target.value)}
                    autoFocus
                    className="min-w-0 flex-1 rounded border border-[var(--t-accent)] bg-[var(--t-paper)] px-2 py-1 text-[13px]"
                  />
                  <button type="submit" className="btn-primary px-2.5 py-1 text-[12px]">
                    Save
                  </button>
                </form>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(p.id);
                      onCloseMobile();
                    }}
                    className="w-full text-left"
                  >
                    <p className="truncate text-[14px] font-medium text-[var(--t-ink)]">{p.name}</p>
                    <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--t-muted)]">
                      <span>{p.readiness.score}/100</span>
                      <span>{p.readiness.confirmedCount} confirmed</span>
                    </div>
                  </button>
                  <div className="mt-2 flex items-center justify-end gap-1 border-t border-[var(--t-line)] pt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(p.id);
                        setRenameVal(p.name);
                      }}
                      aria-label={`Rename ${p.name}`}
                      className="btn-quiet p-1 text-[var(--t-faint)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(p)}
                      aria-label={`Delete ${p.name}`}
                      className="btn-quiet p-1 text-[var(--t-faint)] hover:!text-[var(--t-conf)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}

        {projects.length === 0 && (
          <div className="rounded-[10px] border border-dashed border-[var(--t-line)] p-4 text-center text-[13px] text-[var(--t-faint)]">
            <FolderOpen className="mx-auto mb-1.5 h-5 w-5 opacity-70" />
            No saved projects yet.
          </div>
        )}
      </div>

      {/* Import / Export Workspace */}
      <div className="space-y-2 border-t border-[var(--t-line)] pt-3">
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleFileChange}
        />
        <button
          type="button"
          onClick={exportAllJson}
          disabled={projects.length === 0}
          className="btn-secondary w-full px-3 py-1.5 text-[12.5px]"
        >
          <Download className="h-3.5 w-3.5" />
          Export all JSON
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="btn-secondary w-full px-3 py-1.5 text-[12.5px]"
        >
          <Upload className="h-3.5 w-3.5" />
          Import JSON
        </button>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete project?"
        description={`This will permanently remove “${deleteTarget?.name ?? ""}” from your local browser workspace.`}
        confirmLabel="Delete project"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDelete(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingImport)}
        title="Replace workspace with imported JSON?"
        description={`Validated ${pendingImport?.length ?? 0} project(s). Importing will add/replace matching projects in your workspace. Continue?`}
        confirmLabel="Import projects"
        onCancel={() => setPendingImport(null)}
        onConfirm={() => {
          if (pendingImport) {
            onImportProjects(pendingImport);
            setPendingImport(null);
          }
        }}
      />
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside className="hidden w-[270px] shrink-0 border-r border-[var(--t-line)] bg-[var(--t-paper)] lg:block">
        <div className="sticky top-[70px] h-[calc(100vh-70px)]">{content}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={onCloseMobile} />
          <aside className="relative z-10 h-full w-[285px] max-w-[85vw] border-r border-[var(--t-line)] bg-[var(--t-paper)] shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
