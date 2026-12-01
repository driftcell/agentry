import { afterEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "@/lib/api";
import { AuthProvider } from "@/lib/auth-context";
import type { MeResponse, UserRow } from "@/lib/types";
import { ManageUserDialog } from "./ManageUserDialog";
import { PlatformProvider } from "./PlatformProvider";
import { UsersPanel } from "./UsersPanel";

const root: UserRow = {
  id: "user-1",
  username: "admin",
  display_name: "Administrator",
  role: "superadmin",
  created_at: "2026-01-01T00:00:00Z",
  key_count: 0,
};

const member: UserRow = {
  id: "user-2",
  username: "member",
  display_name: "Member",
  role: "member",
  created_at: "2026-01-01T00:00:00Z",
  key_count: 1,
};

describe("ManageUserDialog", () => {
  const originalMe = api.me;
  const originalList = api.listUsers;
  const originalUpdate = api.updateUser;
  const originalPassword = api.changeUserPassword;
  const originalDelete = api.deleteUser;

  afterEach(() => {
    api.me = originalMe;
    api.listUsers = originalList;
    api.updateUser = originalUpdate;
    api.changeUserPassword = originalPassword;
    api.deleteUser = originalDelete;
  });

  test("uses TanStack Query mutations for profile, password, and deletion", async () => {
    let users = [root, member];
    let profileUpdate: { id: string; username: string; display_name: string } | null = null;
    let passwordUpdate: { id: string; password: string; current_password?: string } | null = null;
    let deletedId: string | null = null;

    api.me = async (): Promise<MeResponse> => ({
      user: {
        id: root.id,
        username: root.username,
        display_name: root.display_name,
        role: root.role,
      },
      projects: [],
      can_approve: true,
      can_platform: true,
    });
    api.listUsers = async () => ({ users });
    api.updateUser = async (id, input) => {
      profileUpdate = { id, ...input };
      const updated = { ...users.find((user) => user.id === id)!, ...input };
      users = users.map((user) => (user.id === id ? updated : user));
      return { user: updated };
    };
    api.changeUserPassword = async (id, input) => {
      passwordUpdate = { id, ...input };
      return { changed: true };
    };
    api.deleteUser = async (id) => {
      deletedId = id;
      const deleted = users.find((user) => user.id === id)!;
      users = users.filter((user) => user.id !== id);
      return { deleted: true, user: { id, username: deleted.username } };
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <PlatformProvider>
            <UsersPanel />
          </PlatformProvider>
        </AuthProvider>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "管理用户 member" }));
    fireEvent.change(screen.getByLabelText("显示名称"), {
      target: { value: "Updated Member" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存资料" }));
    await waitFor(() =>
      expect(profileUpdate).toEqual({
        id: member.id,
        username: member.username,
        display_name: "Updated Member",
      }),
    );

    expect(screen.queryByLabelText("当前密码")).toBeNull();
    fireEvent.change(screen.getByLabelText("新密码"), {
      target: { value: "newpassword123" },
    });
    fireEvent.change(screen.getByLabelText("确认新密码"), {
      target: { value: "newpassword123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "修改密码" }));
    await waitFor(() =>
      expect(passwordUpdate).toEqual({
        id: member.id,
        password: "newpassword123",
        current_password: undefined,
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "删除用户" }));
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }));
    await waitFor(() => expect(deletedId).toBe(member.id));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "管理用户" })).toBeNull());
  });

  test("requires the target original password when an admin edits another admin", async () => {
    const target: UserRow = {
      ...member,
      id: "admin-2",
      username: "peer-admin",
      role: "admin",
    };
    let passwordUpdate: { id: string; password: string; current_password?: string } | null = null;

    api.me = async (): Promise<MeResponse> => ({
      user: {
        id: "admin-1",
        username: "first-admin",
        display_name: "First Admin",
        role: "admin",
      },
      projects: [],
      can_approve: true,
      can_platform: false,
    });
    api.changeUserPassword = async (id, input) => {
      passwordUpdate = { id, ...input };
      return { changed: true };
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ManageUserDialog target={target} onClose={() => {}} />
        </AuthProvider>
      </QueryClientProvider>,
    );

    fireEvent.change(await screen.findByLabelText("目标账号原密码"), {
      target: { value: "target-old-password" },
    });
    fireEvent.change(screen.getByLabelText("新密码"), {
      target: { value: "newpassword123" },
    });
    fireEvent.change(screen.getByLabelText("确认新密码"), {
      target: { value: "newpassword123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "修改密码" }));

    await waitFor(() =>
      expect(passwordUpdate).toEqual({
        id: target.id,
        password: "newpassword123",
        current_password: "target-old-password",
      }),
    );
  });

  test("does not require an original password when a superadmin edits another admin", async () => {
    const target: UserRow = {
      ...member,
      id: "admin-2",
      username: "peer-admin",
      role: "admin",
    };
    api.me = async (): Promise<MeResponse> => ({
      user: {
        id: root.id,
        username: root.username,
        display_name: root.display_name,
        role: root.role,
      },
      projects: [],
      can_approve: true,
      can_platform: true,
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ManageUserDialog target={target} onClose={() => {}} />
        </AuthProvider>
      </QueryClientProvider>,
    );

    await screen.findByText("Danger Zone");
    expect(screen.queryByLabelText("当前密码")).toBeNull();
    expect(screen.queryByLabelText("目标账号原密码")).toBeNull();
  });
});
