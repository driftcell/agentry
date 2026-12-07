import { describe, expect, test } from "bun:test";
import { generateClientSetup } from "@/lib/client-setup";

describe("client-setup generator", () => {
  test("generates an all-project client configuration by default", () => {
    const res = generateClientSetup({
      origin: "https://registry.example.com/",
      access: "client",
    });

    expect(res.url).toBe("https://registry.example.com/mcp");

    const parsedClaude = JSON.parse(res.claudeJson) as {
      mcpServers: Record<string, { url: string; headers: Record<string, string> }>;
    };
    expect(parsedClaude.mcpServers.agentry?.url).toBe("https://registry.example.com/mcp");
    expect(parsedClaude.mcpServers.agentry?.headers).toEqual({
      Authorization: "Bearer ${AGENTRY_API_KEY}",
    });
    expect(res.claudeJson).not.toContain("X-MCP-Project");
  });

  test("uses the project endpoint and project-specific name for client access", () => {
    const res = generateClientSetup({
      origin: "https://registry.example.com",
      projectSlug: "alpha",
      access: "client",
    });

    expect(res.url).toBe("https://registry.example.com/mcp/projects/alpha");

    const parsedClaude = JSON.parse(res.claudeJson) as {
      mcpServers: Record<string, { url: string; headers: Record<string, string> }>;
    };
    expect(parsedClaude.mcpServers["agentry-alpha"]?.url).toBe(
      "https://registry.example.com/mcp/projects/alpha",
    );
    expect(parsedClaude.mcpServers["agentry-alpha"]?.headers.Authorization).toBe(
      "Bearer ${AGENTRY_API_KEY}",
    );

    const parsedOpenCode = JSON.parse(res.opencodeJson) as {
      mcp: Record<string, { type: string; url: string }>;
    };
    expect(parsedOpenCode.mcp["agentry-alpha"]?.type).toBe("remote");
    expect(parsedOpenCode.mcp["agentry-alpha"]?.url).toBe(
      "https://registry.example.com/mcp/projects/alpha",
    );
  });

  test("generates all-project and project-specific admin endpoints", () => {
    const allProjects = generateClientSetup({
      origin: "http://localhost:8080",
      access: "admin",
    });
    expect(allProjects.url).toBe("http://localhost:8080/admin/mcp");
    expect(allProjects.claudeCli).toContain(" agentry-admin http://localhost:8080/admin/mcp ");

    const project = generateClientSetup({
      origin: "http://localhost:8080",
      projectSlug: "beta",
      access: "admin",
    });
    expect(project.url).toBe("http://localhost:8080/admin/mcp/projects/beta");
    expect(project.claudeJson).toContain('"agentry-beta-admin"');
    expect(project.opencodeJson).not.toContain("X-MCP-Project");
  });
});
