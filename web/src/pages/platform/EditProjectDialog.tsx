import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import { ME_QUERY_KEY } from "@/lib/auth-context";
import type { MeResponse, Project } from "@/lib/types";
import { usePlatform } from "./PlatformProvider";

function EditProjectForm({ project }: { project: Project }) {
  const { actions } = usePlatform();
  const queryClient = useQueryClient();
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [budget, setBudget] = useState(String(project.token_budget));
  const [error, setError] = useState<string | null>(null);

  const updateProject = useMutation({
    mutationFn: (input: { name: string; description: string; token_budget: number }) =>
      api.updateProject(project.slug, input),
    onSuccess: async (result) => {
      queryClient.setQueryData<MeResponse>(ME_QUERY_KEY, (current) =>
        current
          ? {
              ...current,
              projects: current.projects.map((item) =>
                item.slug === project.slug ? result.project : item,
              ),
            }
          : current,
      );
      setError(null);
      actions.cancelEdit();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["workspace", project.slug] }),
      ]);
    },
    onError: (err) => {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : "保存项目失败。");
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const nextName = name.trim();
    const nextBudget = Number(budget);

    if (!nextName) {
      setError("请填写项目名称。");
      return;
    }
    if (!Number.isInteger(nextBudget) || nextBudget <= 0) {
      setError("Token 预算必须为正整数。");
      return;
    }

    setError(null);
    updateProject.mutate({
      name: nextName,
      description: description.trim(),
      token_budget: nextBudget,
    });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>编辑项目</DialogTitle>
        <DialogDescription>修改项目名称、描述和 Token 预算，项目标识保持不变。</DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="mt-3 space-y-3">
        {error ? (
          <div className="border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 font-mono">
            {error}
          </div>
        ) : null}

        <div className="space-y-1">
          <span className="block text-xs font-medium text-ink">项目标识 (Slug)</span>
          <div className="border border-hairline bg-subtle/60 px-2.5 py-2 font-mono text-xs text-ink-secondary">
            {project.slug}
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="edit-proj-name" className="block text-xs font-medium text-ink">
            名称
          </label>
          <Input
            id="edit-proj-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="edit-proj-desc" className="block text-xs font-medium text-ink">
            描述（可选）
          </label>
          <Textarea
            id="edit-proj-desc"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={2}
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="edit-proj-budget" className="block text-xs font-medium text-ink">
            Token 预算上限
          </label>
          <Input
            id="edit-proj-budget"
            type="number"
            min={1}
            step={1}
            value={budget}
            onChange={(event) => setBudget(event.target.value)}
            className="mono-num"
            required
          />
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={actions.cancelEdit}
            disabled={updateProject.isPending}
          >
            取消
          </Button>
          <Button type="submit" size="sm" disabled={updateProject.isPending}>
            {updateProject.isPending ? "正在保存…" : "保存"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function EditProjectDialog() {
  const { state, actions } = usePlatform();
  const target = state.editTarget;

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open) actions.cancelEdit();
      }}
    >
      <DialogContent>
        {target ? <EditProjectForm key={target.id} project={target} /> : null}
      </DialogContent>
    </Dialog>
  );
}
