import type { OpenClawConfig, ResolvedOneBotAccount } from "./types";
import { applyOneBotAccountConfig, listOneBotAccountIds, resolveOneBotAccount } from "./config";

/**
 * Minimal OpenClaw-style OneBot channel plugin skeleton.
 *
 * The important part is account-level configuration. OpenClaw can bind:
 *   channel=onebot + accountId=t01 -> tutor01
 *   channel=onebot + accountId=t02 -> tutor02
 */
export const onebotMultiAccountPlugin = {
  id: "openclaw-onebot-multi-account",
  meta: {
    id: "openclaw-onebot-multi-account",
    label: "OneBot Multi Account",
    selectionLabel: "OneBot Multi Account Router",
    blurb: "Expose multiple logical OneBot accounts for multiple OpenClaw agents."
  },
  capabilities: {
    chatTypes: ["direct", "group"],
    media: true,
    reactions: true,
    blockStreaming: true
  },
  config: {
    listAccountIds: (cfg: OpenClawConfig): string[] => listOneBotAccountIds(cfg),
    resolveAccount: (cfg: OpenClawConfig, accountId?: string | null): ResolvedOneBotAccount =>
      resolveOneBotAccount(cfg, accountId),
    defaultAccountId: (): string => "default",
    isConfigured: (account: ResolvedOneBotAccount): boolean =>
      Boolean(account?.enabled && account?.wsUrl && account?.httpUrl),
    describeAccount: (account: ResolvedOneBotAccount) => ({
      accountId: account.accountId,
      name: account.name,
      enabled: account.enabled,
      configured: Boolean(account.wsUrl && account.httpUrl)
    })
  },
  setup: {
    applyAccountConfig: ({
      cfg,
      accountId,
      input
    }: {
      cfg: OpenClawConfig;
      accountId: string;
      input: {
        token?: string;
        name?: string;
        wsUrl?: string;
        httpUrl?: string;
        accessToken?: string;
      };
    }): OpenClawConfig => {
      let wsUrl = input.wsUrl || "";
      let httpUrl = input.httpUrl || "";
      let accessToken = input.accessToken;

      // Token format: wsUrl,httpUrl[,accessToken]
      if (input.token) {
        const parts = input.token.split(",");
        wsUrl ||= parts[0]?.trim() || "";
        httpUrl ||= parts[1]?.trim() || "";
        accessToken ||= parts[2]?.trim() || undefined;
      }

      return applyOneBotAccountConfig(cfg, accountId, {
        wsUrl,
        httpUrl,
        accessToken,
        name: input.name
      });
    }
  }
};

