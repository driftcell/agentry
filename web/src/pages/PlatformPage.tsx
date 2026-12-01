import { Folder, KeyRound, Plug, Users } from "lucide-react";
import { FadeTransition } from "@/components/FadeTransition";
import { PageHeader, PageShell, PageTitle } from "@/components/PageShell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiKeysPanel } from "./platform/ApiKeysPanel";
import { ClientSetupPanel } from "./platform/ClientSetupPanel";
import { PlatformProvider, usePlatform } from "./platform/PlatformProvider";
import { ProjectsPanel } from "./platform/ProjectsPanel";
import type { PlatformTab } from "./platform/types";
import { UsersPanel } from "./platform/UsersPanel";

function PlatformShell() {
  const { state, actions, meta } = usePlatform();

  return (
    <PageShell>
      <PageHeader>
        <PageTitle>平台管理</PageTitle>
      </PageHeader>

      <Tabs value={state.tab} onValueChange={(value) => actions.setTab(value as PlatformTab)}>
        <TabsList variant="line">
          <TabsTrigger value="projects">
            <Folder aria-hidden="true" />
            项目 ({meta.projects.length})
          </TabsTrigger>
          <TabsTrigger value="keys">
            <KeyRound aria-hidden="true" />
            API Key
          </TabsTrigger>
          <TabsTrigger value="users">
            <Users aria-hidden="true" />
            用户
          </TabsTrigger>
          <TabsTrigger value="setup">
            <Plug aria-hidden="true" />
            客户端接入
          </TabsTrigger>
        </TabsList>

        <TabsContent value="projects">
          <FadeTransition>
            <ProjectsPanel />
          </FadeTransition>
        </TabsContent>

        <TabsContent value="keys">
          <FadeTransition>
            <ApiKeysPanel />
          </FadeTransition>
        </TabsContent>

        <TabsContent value="users">
          <FadeTransition>
            <UsersPanel />
          </FadeTransition>
        </TabsContent>

        <TabsContent value="setup">
          <FadeTransition>
            <ClientSetupPanel />
          </FadeTransition>
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}

export function PlatformPage({ initialTab }: { initialTab?: PlatformTab }) {
  return (
    <PlatformProvider initialTab={initialTab}>
      <PlatformShell />
    </PlatformProvider>
  );
}
