export type ClientKind = "claude-code" | "opencode";
export type ClientAccess = "client" | "admin";

export interface ClientSetupInput {
  origin: string;
  projectSlug?: string | null;
  access: ClientAccess;
  serverName?: string;
}

export interface ClientSetupResult {
  url: string;
  claudeJson: string;
  claudeCli: string;
  opencodeJson: string;
}

export function buildMcpUrl(
  origin: string,
  access: ClientAccess,
  projectSlug?: string | null,
): string {
  const base = origin.replace(/\/+$/, "");
  const endpoint = access === "admin" ? "/admin/mcp" : "/mcp";
  const slug = projectSlug?.trim();
  return slug ? `${base}${endpoint}/projects/${encodeURIComponent(slug)}` : `${base}${endpoint}`;
}

export function generateClientSetup(input: ClientSetupInput): ClientSetupResult {
  const projectSlug = input.projectSlug?.trim() || null;
  const url = buildMcpUrl(input.origin, input.access, projectSlug);
  const isAdmin = input.access === "admin";

  const rawServerName =
    input.serverName?.trim() ||
    (projectSlug
      ? `agentry-${projectSlug}${isAdmin ? "-admin" : ""}`
      : isAdmin
        ? "agentry-admin"
        : "agentry");
  const serverName = rawServerName.replace(/[^a-zA-Z0-9_-]/g, "-") || "agentry";

  const claudeHeaders = {
    Authorization: "Bearer ${AGENTRY_API_KEY}",
  };

  const claudeJson = JSON.stringify(
    {
      mcpServers: {
        [serverName]: {
          type: "http",
          url,
          headers: claudeHeaders,
        },
      },
    },
    null,
    2,
  );

  const cliHeaderArgs = Object.entries(claudeHeaders)
    .map(([key, value]) => `--header "${key}: ${value}"`)
    .join(" ");
  const claudeCli = `claude mcp add --transport http ${serverName} ${url} ${cliHeaderArgs}`;

  const opencodeJson = JSON.stringify(
    {
      $schema: "https://opencode.ai/config.json",
      mcp: {
        [serverName]: {
          type: "remote",
          url,
          headers: {
            Authorization: "Bearer {env:AGENTRY_API_KEY}",
          },
          enabled: true,
        },
      },
    },
    null,
    2,
  );

  return {
    url,
    claudeJson,
    claudeCli,
    opencodeJson,
  };
}
