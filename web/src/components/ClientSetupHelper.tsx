import { useMemo, useState } from "react";
import { Terminal } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { Button } from "@/components/ui/button";
import { Combobox, ComboboxContent, ComboboxItem, ComboboxList, ComboboxTrigger, ComboboxValue } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { generateClientSetup, type ClientAccess } from "@/lib/client-setup";
import type { Project } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ClientSetupHelperProps {
  projects: Project[];
}

const ACCESS_OPTIONS: ReadonlyArray<{
  access: ClientAccess;
  label: string;
  description: string;
}> = [
  {
    access: "client",
    label: "客户端权限",
    description: "读取项目内容，适用于日常客户端接入",
  },
  {
    access: "admin",
    label: "管理员权限",
    description: "用于提交修订、处理冲突与激活等管理操作",
  },
];

function CopyBlock({ title, code }: { title: string; code: string }) {
  return (
    <div className="border border-hairline bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-subtle/50 px-3 py-2">
        <p className="font-mono text-xs font-semibold text-ink">{title}</p>
        <CopyButton value={code} showLabel variant="outline" size="xs" />
      </div>
      <pre className="p-3 font-mono text-xs leading-relaxed text-ink overflow-x-auto whitespace-pre">
        {code}
      </pre>
    </div>
  );
}

export function ClientSetupHelper({ projects }: ClientSetupHelperProps) {
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:8080";
  const [projectSlug, setProjectSlug] = useState("");
  const [access, setAccess] = useState<ClientAccess>("client");
  const [serverName, setServerName] = useState("");

  const projectOptions = [
    { value: "", label: "全部项目" },
    ...projects.map((project) => ({ value: project.slug, label: project.slug })),
  ];
  const selectedProject = projectOptions.find((project) => project.value === projectSlug) ?? null;

  const setup = useMemo(
    () =>
      generateClientSetup({
        origin,
        projectSlug,
        access,
        serverName,
      }),
    [origin, projectSlug, access, serverName],
  );

  return (
    <div className="space-y-4">
      <div className="border border-hairline bg-surface p-4 space-y-4">
        <h2 className="text-sm font-semibold text-ink border-b border-hairline pb-2.5">
          生成客户端配置
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="setup-project" className="block text-xs text-ink-muted">
              项目
            </label>
            <Combobox
              items={projectOptions}
              value={selectedProject}
              onValueChange={(next) => setProjectSlug(next?.value ?? "")}
              itemToStringLabel={(item) => item.label}
              itemToStringValue={(item) => item.value}
              isItemEqualToValue={(item, current) => item.value === current.value}
            >
              <ComboboxTrigger
                id="setup-project"
                render={
                  <Button variant="outline" size="sm" className="w-full justify-between font-mono" />
                }
              >
                <ComboboxValue />
              </ComboboxTrigger>
              <ComboboxContent>
                <ComboboxList>
                  {(item) => (
                    <ComboboxItem key={item.value || "__all__"} value={item}>
                      {item.label}
                    </ComboboxItem>
                  )}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="setup-server-name" className="block text-xs text-ink-muted">
              配置名称（可选）
            </label>
            <Input
              id="setup-server-name"
              value={serverName}
              onChange={(event) => setServerName(event.target.value)}
              placeholder="agentry"
              className="font-mono"
            />
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs text-ink-muted">接入方式</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ACCESS_OPTIONS.map((option) => {
              const selected = access === option.access;
              return (
                <button
                  key={option.access}
                  type="button"
                  onClick={() => setAccess(option.access)}
                  aria-pressed={selected}
                  className={cn(
                    "text-left rounded-sm border p-2.5 transition-colors space-y-1 cursor-pointer",
                    selected
                      ? "border-zinc-950 bg-zinc-950 text-zinc-50"
                      : "border-hairline bg-white text-ink hover:border-zinc-400",
                  )}
                >
                  <div className="text-xs font-semibold">{option.label}</div>
                  <div
                    className={cn(
                      "text-[11px] leading-snug",
                      selected ? "text-zinc-300" : "text-ink-muted",
                    )}
                  >
                    {option.description}
                  </div>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] leading-relaxed text-ink-muted">
            实际可用权限与项目范围由 API Key 开通时的配置决定。
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border border-hairline bg-subtle/40 px-3 py-2 text-xs font-mono">
          <span className="flex items-center gap-1.5 text-ink">
            <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>地址：{setup.url}</span>
          </span>
          <span className="text-ink-muted">令牌请配置环境变量 AGENTRY_API_KEY</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <CopyBlock title="Claude Code (.mcp.json)" code={setup.claudeJson} />
          <CopyBlock title="OpenCode (opencode.json)" code={setup.opencodeJson} />
        </div>

        <CopyBlock title="Claude Code 命令行" code={setup.claudeCli} />
      </div>
    </div>
  );
}
