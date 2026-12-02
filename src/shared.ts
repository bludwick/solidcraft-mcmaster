// What the main process and the toolbar exchange.

export type MessageKind = 'info' | 'busy' | 'ok' | 'warn' | 'error';

export interface ToolbarState {
  solidcraft: { running: boolean; port: number; cli: string | null };
  autoInsert: boolean;
  folder: string;
  recent: { file: string; label: string }[];
  message: { text: string; kind: MessageKind } | null;
  canGoBack: boolean;
  canGoForward: boolean;
}

export const ACTIONS = ['back', 'forward', 'home', 'reload', 'set-auto-insert', 'open-folder', 'change-folder', 'insert-again', 'locate-cli'] as const;
export type Action = (typeof ACTIONS)[number];
