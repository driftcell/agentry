import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Badge } from "@/components/ui/badge";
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
import { api, ApiError } from "@/lib/api";
import { ME_QUERY_KEY, useAuth } from "@/lib/auth-context";
import type { MeResponse, UserRow } from "@/lib/types";
import { roleLabel } from "./types";

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? `${error.code}: ${error.message}` : fallback;
}

function UserProfileForm({ target }: { target: UserRow }) {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [username, setUsername] = useState(target.username);
  const [displayName, setDisplayName] = useState(target.display_name);
  const [error, setError] = useState<string | null>(null);

  const updateUser = useMutation({
    mutationFn: (input: { username: string; display_name: string }) =>
      api.updateUser(target.id, input),
    onSuccess: async (result) => {
      queryClient.setQueryData<{ users: UserRow[] }>(["users"], (current) =>
        current
          ? {
              users: current.users.map((item) => (item.id === target.id ? result.user : item)),
            }
          : current,
      );
      if (currentUser?.id === target.id) {
        queryClient.setQueryData<MeResponse>(ME_QUERY_KEY, (current) =>
          current
            ? {
                ...current,
                user: {
                  ...current.user,
                  username: result.user.username,
                  display_name: result.user.display_name,
                },
              }
            : current,
        );
      }
      setError(null);
      toast.success("用户资料已保存");
      await queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (err) => setError(errorMessage(err, "保存用户资料失败。")),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const nextUsername = username.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$/.test(nextUsername)) {
      setError("用户名需为 3–64 位字母、数字、点、下划线或连字符。");
      return;
    }
    setError(null);
    updateUser.mutate({ username: nextUsername, display_name: displayName.trim() });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xs font-semibold text-ink">用户信息</h3>
        <Badge variant={target.role === "superadmin" ? "default" : "secondary"}>
          {roleLabel(target.role)}
        </Badge>
      </div>
      {error ? <p className="font-mono text-xs text-red-800">{error}</p> : null}
      <div className="space-y-1">
        <label htmlFor="manage-user-username" className="block text-xs font-medium text-ink">
          用户名
        </label>
        <Input
          id="manage-user-username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          autoComplete="off"
          required
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="manage-user-display" className="block text-xs font-medium text-ink">
          显示名称
        </label>
        <Input
          id="manage-user-display"
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
        />
      </div>
      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={updateUser.isPending}>
          {updateUser.isPending ? "正在保存…" : "保存资料"}
        </Button>
      </div>
    </form>
  );
}

function UserPasswordForm({ target }: { target: UserRow }) {
  const { user: currentUser } = useAuth();
  const isSelf = currentUser?.id === target.id;
  const requiresCurrentPassword =
    isSelf || (currentUser?.role === "admin" && target.role === "admin");
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);

  const changePassword = useMutation({
    mutationFn: (input: { password: string; current_password?: string }) =>
      api.changeUserPassword(target.id, input),
    onSuccess: () => {
      setCurrentPassword("");
      setPassword("");
      setConfirmation("");
      setError(null);
      toast.success("密码已修改");
    },
    onError: (err) => setError(errorMessage(err, "修改密码失败。")),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (requiresCurrentPassword && !currentPassword) {
      setError("请输入原密码。");
      return;
    }
    if (password.length < 8) {
      setError("新密码至少 8 个字符。");
      return;
    }
    if (password !== confirmation) {
      setError("两次输入的新密码不一致。");
      return;
    }
    setError(null);
    changePassword.mutate({
      password,
      current_password: requiresCurrentPassword ? currentPassword : undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 border-t border-hairline pt-4">
      <h3 className="text-xs font-semibold text-ink">修改密码</h3>
      {error ? <p className="font-mono text-xs text-red-800">{error}</p> : null}
      {requiresCurrentPassword ? (
        <div className="space-y-1">
          <label htmlFor="manage-user-current-password" className="block text-xs font-medium text-ink">
            {isSelf ? "当前密码" : "目标账号原密码"}
          </label>
          <Input
            id="manage-user-current-password"
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="manage-user-new-password" className="block text-xs font-medium text-ink">
            新密码
          </label>
          <Input
            id="manage-user-new-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="manage-user-confirm-password" className="block text-xs font-medium text-ink">
            确认新密码
          </label>
          <Input
            id="manage-user-confirm-password"
            type="password"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
          />
        </div>
      </div>
      <div className="flex justify-end">
        <Button type="submit" size="sm" variant="outline" disabled={changePassword.isPending}>
          {changePassword.isPending ? "正在修改…" : "修改密码"}
        </Button>
      </div>
    </form>
  );
}

function UserDangerZone({ target, onDeleted }: { target: UserRow; onDeleted: () => void }) {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isSelf = currentUser?.id === target.id;
  const canDelete =
    !isSelf &&
    (currentUser?.role === "superadmin" ||
      (currentUser?.role === "admin" && target.role !== "superadmin"));

  const deleteUser = useMutation({
    mutationFn: () => api.deleteUser(target.id),
    onSuccess: async () => {
      setConfirmOpen(false);
      setError(null);
      onDeleted();
      toast.success(`用户 ${target.username} 已删除`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["users"] }),
        queryClient.invalidateQueries({ queryKey: ["project-keys"] }),
      ]);
    },
    onError: (err) => setError(errorMessage(err, "删除用户失败。")),
  });

  if (!canDelete) return null;

  return (
    <section className="space-y-3 border border-red-300 bg-red-50/40 p-3">
      <div>
        <h3 className="text-xs font-semibold text-red-950">Danger Zone</h3>
        <p className="mt-1 text-xs text-red-900">
          删除后，该用户的登录会话、项目成员关系和 API Key 会一并移除。
        </p>
      </div>
      {error ? <p className="font-mono text-xs text-red-800">{error}</p> : null}
      <Button
        type="button"
        variant="destructive"
        size="sm"
        onClick={() => setConfirmOpen(true)}
      >
        删除用户
      </Button>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`删除用户 ${target.username}？`}
        description="此操作不可撤销。该用户的会话、成员关系和 API Key 将被删除，审计记录会保留。"
        confirmLabel="确认删除"
        variant="destructive"
        pending={deleteUser.isPending}
        onConfirm={() => deleteUser.mutate()}
      />
    </section>
  );
}

export function ManageUserDialog({ target, onClose }: { target: UserRow; onClose: () => void }) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>管理用户</DialogTitle>
          <DialogDescription>
            编辑 <span className="font-mono">{target.username}</span> 的资料和登录密码。
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <UserProfileForm target={target} />
          <UserPasswordForm target={target} />
          <UserDangerZone target={target} onDeleted={onClose} />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
