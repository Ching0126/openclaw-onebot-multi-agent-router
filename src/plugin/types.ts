export interface OneBotAccountConfig {
  enabled?: boolean;
  name?: string;
  wsUrl?: string;
  httpUrl?: string;
  accessToken?: string;
  sharedDir?: string;
  containerSharedDir?: string;
  allowFrom?: string[];
}

export interface ResolvedOneBotAccount {
  accountId: string;
  name?: string;
  enabled: boolean;
  wsUrl: string;
  httpUrl: string;
  accessToken?: string;
  allowFrom?: string[];
  config: OneBotAccountConfig;
}

export interface OneBotChannelConfig extends OneBotAccountConfig {
  accounts?: Record<string, OneBotAccountConfig>;
}

export interface OpenClawConfig {
  channels?: {
    onebot?: OneBotChannelConfig;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface OneBotMessageSegment {
  type: string;
  data: Record<string, unknown>;
}

export interface OneBotMessageEvent {
  post_type: "message";
  message_type: "private" | "group";
  sub_type?: string;
  message_id?: number;
  user_id: number;
  group_id?: number;
  message: OneBotMessageSegment[] | string;
  raw_message?: string;
  self_id?: number;
  time?: number;
  sender?: {
    user_id: number;
    nickname?: string;
    card?: string;
  };
}

