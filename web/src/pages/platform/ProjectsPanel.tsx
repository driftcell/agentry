import { useState } from "react";
import { Plus } from "lucide-react";
import { CopyableHash } from "@/components/CopyableHash";
import {
  DataTable,
  DataTableBody,
  DataTableHead,
  DataTableHeaderCell,
} from "@/components/DataTable";
import { PanelStack, PanelToolbar } from "@/components/Panel";
import { EmptyPanel } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatTokens } from "@/lib/format";
import { usePlatform } from "./PlatformProvider";
import { CreateProjectDialog } from "./CreateProjectDialog";
import { DeleteProjectDialog } from "./DeleteProjectDialog";
import { EditProjectDialog } from "./EditProjectDialog";

export function ProjectsPanel() {
  const { meta, actions } = usePlatform();
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <PanelStack>
      {meta.canApprove ? (
        <PanelToolbar>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>新建项目</span>
          </Button>
        </PanelToolbar>
      ) : null}

      {meta.projects.length === 0 ? (
        <EmptyPanel title="暂无项目" />
      ) : (
        <DataTable>
          <DataTableHead>
            <DataTableHeaderCell>项目标识</DataTableHeaderCell>
            <DataTableHeaderCell>名称</DataTableHeaderCell>
            <DataTableHeaderCell>当前版本</DataTableHeaderCell>
            <DataTableHeaderCell align="right">Token 预算</DataTableHeaderCell>
            <DataTableHeaderCell align="right">操作</DataTableHeaderCell>
          </DataTableHead>
          <DataTableBody>
              {meta.projects.map((project) => (
                <tr key={project.id} className="hover:bg-subtle/40">
                  <td className="px-3 py-2.5 font-mono font-semibold text-ink">
                    {project.slug}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-ink">{project.name}</div>
                    {project.description ? (
                      <div className="text-[11px] text-ink-muted">{project.description}</div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5">
                    {project.active_revision_id ? (
                      <CopyableHash value={project.active_revision_id} />
                    ) : (
                      <Badge variant="outline" className="border-dashed text-muted-foreground">
                        未激活
                      </Badge>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right mono-num text-ink">
                    {formatTokens(project.token_budget)} tok
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center gap-3">
                      {meta.canApprove ? (
                        <button
                          type="button"
                          onClick={() => actions.requestEdit(project)}
                          title={`编辑项目 ${project.slug}`}
                          aria-label={`编辑项目 ${project.slug}`}
                          className="text-xs text-ink underline underline-offset-2 cursor-pointer"
                        >
                          编辑
                        </button>
                      ) : null}
                      {meta.canPlatform ? (
                        <button
                          type="button"
                          onClick={() => actions.requestDelete(project)}
                          title={`删除项目 ${project.slug}`}
                          aria-label={`删除项目 ${project.slug}`}
                          className="text-xs text-red-700 underline underline-offset-2 cursor-pointer"
                        >
                          删除
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
          </DataTableBody>
        </DataTable>
      )}

      <CreateProjectDialog open={createOpen} onOpenChange={setCreateOpen} />
      <EditProjectDialog />
      <DeleteProjectDialog />
    </PanelStack>
  );
}
