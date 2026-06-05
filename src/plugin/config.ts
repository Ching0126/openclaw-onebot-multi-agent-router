import type {
  OpenClawConfig,
  OneBotAccountConfig,
  OneBotChannelConfig,
  ResolvedOneBotAccount
} from "./types";

const DEFAULT_ACCOUNT_ID = "default";

export function listOneBotAccountIds(cfg: OpenClawConfig): string[] {
  const ids = new Set<string>();
  const onebot = cfg.channels?.onebot;

  if (onebot?.wsUrl || onebot?.httpUrl) {
    ids.add(DEFAULT_ACCOUNT_ID);
  }

  if (onebot?.accounts) {
    for (const [accountId, account] of Object.entries(onebot.accounts)) {
      if (account?.wsUrl || account?.httpUrl) {
        ids.add(accountId);
      }
    }
  }

  return Array.from(ids);
}

export function resolveOneBotAccount(
  cfg: OpenClawConfig,
  accountId?: string | null
): ResolvedOneBotAccount {
  const resolvedAccountId = accountId || DEFAULT_ACCOUNT_ID;
  const onebot = cfg.channels?.onebot;

  let accountConfig: OneBotAccountConfig = {};

  if (resolvedAccountId === DEFAULT_ACCOUNT_ID) {
    accountConfig = {
      enabled: onebot?.enabled,
      name: onebot?.name,
      wsUrl: onebot?.wsUrl,
      httpUrl: onebot?.httpUrl,
      accessToken: onebot?.accessToken,
      sharedDir: onebot?.sharedDir,
      containerSharedDir: onebot?.containerSharedDir,
      allowFrom: onebot?.allowFrom
    };
  } else {
    accountConfig = onebot?.accounts?.[resolvedAccountId] || {};
  }

  let wsUrl = accountConfig.wsUrl || "";
  let httpUrl = accountConfig.httpUrl || "";
  let accessToken = accountConfig.accessToken;

  if (resolvedAccountId === DEFAULT_ACCOUNT_ID) {
    wsUrl ||= process.env.ONEBOT_WS_URL || "";
    httpUrl ||= process.env.ONEBOT_HTTP_URL || "";
    accessToken ||= process.env.ONEBOT_ACCESS_TOKEN;
  }

  return {
    accountId: resolvedAccountId,
    name: accountConfig.name,
    enabled: accountConfig.enabled !== false,
    wsUrl,
    httpUrl,
    accessToken,
    allowFrom: accountConfig.allowFrom,
    config: accountConfig
  };
}

export function applyOneBotAccountConfig(
  cfg: OpenClawConfig,
  accountId: string,
  input: {
    wsUrl?: string;
    httpUrl?: string;
    accessToken?: string;
    sharedDir?: string;
    containerSharedDir?: string;
    name?: string;
  }
): OpenClawConfig {
  const next: OpenClawConfig = { ...cfg };
  const channels = { ...next.channels };
  const onebot: OneBotChannelConfig = { ...channels.onebot, enabled: true };

  if (accountId === DEFAULT_ACCOUNT_ID) {
    channels.onebot = {
      ...onebot,
      ...compact(input)
    };
  } else {
    channels.onebot = {
      ...onebot,
      accounts: {
        ...onebot.accounts,
        [accountId]: {
          ...onebot.accounts?.[accountId],
          enabled: true,
          ...compact(input)
        }
      }
    };
  }

  next.channels = channels;
  return next;
}

function compact<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined && value !== "")
  ) as Partial<T>;
}

