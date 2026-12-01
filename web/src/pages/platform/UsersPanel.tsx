import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { ErrorPanel, LoadingPanel } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatRelativeTime, formatTimestamp, formatTokens } from "@/lib/format";
import type { UserRow } from "@/lib/types";
import { CreateUserDialog } from "./CreateUserDialog";
import { ManageUserDialog } from "./ManageUserDialog";
import { usePlatform } from "./PlatformProvider";
import { roleLabel } from "./types";

export function UsersPanel() {
  const { meta } = usePlatform();
  const { user: currentUser } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);
  const [manageTarget, setManageTarget] = useState<UserRow | null>(null);

  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: () => api.listUsers(),
  });

  const canManage = (target: UserRow) =>
    currentUser?.id === target.id ||
    (meta.canPlatform && currentUser?.id !== target.id) ||
    (currentUser?.role === "admin" && target.role !== "superadmin");

  return (
    <div className="space-y-4">
      {meta.canPlatform ? (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>新建用户</span>
          </Button>
        </div>
      ) : null}

      {usersQuery.isLoading ? (
        <LoadingPanel label="加载中…" />
      ) : usersQuery.error ? (
        <ErrorPanel
          title="用户加载失败"
          error={usersQuery.error}
          onRetry={() => void usersQuery.refetch()}
        />
      ) : (
        <div className="overflow-x-auto border border-hairline bg-surface">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-hairline bg-subtle/60 text-left text-[11px] text-ink-muted">
                <th className="px-3 py-2 font-medium">用户名</th>
                <th className="px-3 py-2 font-medium">显示名称</th>
                <th className="px-3 py-2 font-medium">角色</th>
                <th className="px-3 py-2 text-right font-medium">密钥数</th>
                <th className="px-3 py-2 text-right font-medium">创建时间</th>
                <th className="px-3 py-2 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {(usersQuery.data?.users ?? []).map((user) => (
                <tr key={user.id} className="hover:bg-subtle/40">
                  <td className="px-3 py-2.5 font-mono font-semibold text-ink">
                    {user.username}
                  </td>
                  <td className="px-3 py-2.5 text-ink-secondary">
                    {user.display_name || "—"}
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge
                      variant={
                        user.role === "superadmin"
                          ? "default"
                          : user.role === "admin"
                            ? "outline"
                            : "secondary"
                      }
                    >
                      {roleLabel(user.role)}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right mono-num text-ink">
                    {formatTokens(user.key_count)}
                  </td>
                  <td
                    title={formatTimestamp(user.created_at)}
                    className="px-3 py-2.5 text-right mono-num text-ink-muted"
                  >
                    {formatRelativeTime(user.created_at)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={!canManage(user)}
                      onClick={() => setManageTarget(user)}
                      aria-label={`管理用户 ${user.username}`}
                    >
                      管理
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <CreateUserDialog open={createOpen} onOpenChange={setCreateOpen} />
      {manageTarget ? (
        <ManageUserDialog
          key={manageTarget.id}
          target={manageTarget}
          onClose={() => setManageTarget(null)}
        />
      ) : null}
    </div>
  );
}
