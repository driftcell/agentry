import { afterEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "@/lib/api";
import { AuthProvider, ME_QUERY_KEY } from "@/lib/auth-context";
import type { MeResponse, Project } from "@/lib/types";
import { PlatformProvider } from "./PlatformProvider";
import { ProjectsPanel } from "./ProjectsPanel";

const project = (slug: string, name: string): Project => ({
  id: `id-${slug}`,
  slug,
  name,
  description: "",
  token_budget: 200000,
  active_revision_id: slug === "default" ? "revision-1" : null,
});

describe("EditProjectDialog", () => {
  const originalMe = api.me;
  const originalUpdate = api.updateProject;

  afterEach(() => {
    api.me = originalMe;
    api.updateProject = originalUpdate;
  });

  test("edits project metadata through TanStack Query and updates the shared cache", async () => {
    let projects = [project("default", "Default"), project("trash", "Trash")];
    let update: { slug: string; name: string; description: string; token_budget: number } | null =
      null;

    api.me = async (): Promise<MeResponse> => ({
      user: {
        id: "user-1",
        username: "admin",
        display_name: "Admin",
        role: "superadmin",
      },
      projects,
      can_approve: true,
      can_platform: true,
    });
    api.updateProject = async (slug, input) => {
      update = { slug, ...input };
      const updated = { ...projects.find((item) => item.slug === slug)!, ...input };
      projects = projects.map((item) => (item.slug === slug ? updated : item));
      return { project: updated };
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <PlatformProvider>
            <ProjectsPanel />
          </PlatformProvider>
        </AuthProvider>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "编辑项目 trash" }));
    expect(screen.getByRole("heading", { name: "编辑项目" })).toBeDefined();

    fireEvent.change(screen.getByLabelText("名称"), { target: { value: "Trash Updated" } });
    fireEvent.change(screen.getByLabelText("描述（可选）"), {
      target: { value: "Updated description" },
    });
    fireEvent.change(screen.getByLabelText("Token 预算上限"), {
      target: { value: "350000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(update).toEqual({
        slug: "trash",
        name: "Trash Updated",
        description: "Updated description",
        token_budget: 350000,
      }),
    );
    await waitFor(() => {
      const cached = queryClient
        .getQueryData<MeResponse>(ME_QUERY_KEY)
        ?.projects.find((item) => item.slug === "trash");
      expect(cached?.name).toBe("Trash Updated");
      expect(cached?.token_budget).toBe(350000);
    });
    await waitFor(() => expect(screen.queryByRole("heading", { name: "编辑项目" })).toBeNull());

    expect(screen.queryByRole("link", { name: "查看" })).toBeNull();
    expect(screen.queryByRole("link", { name: "文件" })).toBeNull();
    expect(screen.queryByRole("button", { name: "密钥" })).toBeNull();
  });
});
