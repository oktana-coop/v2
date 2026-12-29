import type { IpcRenderer } from 'electron';

import {
  type Email,
  type GithubUserInfo,
  type Username,
} from './src/modules/auth';
import { type RendererConfig } from './src/modules/config/browser';
import {
  OpenOrCreateProjectArgs,
  type OpenOrCreateProjectResult,
  type OpenProjectByIdArgs,
  type OpenProjectByIdResult,
  type ProjectContentChangeEventsArgs,
  type ProjectStore,
} from './src/modules/domain/project';
import {
  type ContextMenuAction,
  type ContextMenuPayload,
  type IPCResult,
  type PromisifyEffects,
  type UpdateState,
} from './src/modules/infrastructure/cross-platform';
import { type Filesystem as FilesystemAPI } from './src/modules/infrastructure/filesystem';
import {
  GithubDeviceFlowVerificationInfo,
  type GithubRepositoryAccess,
  type GithubRepositoryInfo,
  type ResolvedArtifactId,
} from './src/modules/infrastructure/version-control';
import { type Wasm as WasmAPI } from './src/modules/infrastructure/wasm';
import { type EditorAppearancePreferences } from './src/modules/personalization/appearance/editor';
import {
  type ResolvedTheme,
  type Theme,
} from './src/modules/personalization/appearance/theme';
import { type UIAppearancePreferences } from './src/modules/personalization/appearance/ui';
import { type ExportTemplatePreferences } from './src/modules/personalization/export-templates';

export type UnregisterListenerFn = () => void;

export type ElectronAPI = {
  isMac: boolean;
  isWindows: boolean;
  isLinux: boolean;
  onReceiveProcessId: (callback: (processId: string) => void) => IpcRenderer;
  sendCurrentDocumentId: (id: ResolvedArtifactId) => void;
  openExternalLink: (url: string) => void;
  clearWebStorage: () => Promise<void>;
  checkForUpdate: () => Promise<void>;
  onUpdateStateChange: (
    callback: (updateState: UpdateState) => void
  ) => () => void;
  downloadUpdate: () => Promise<void>;
  restartToInstallUpdate: () => Promise<void>;
  onToggleCommandPalette: (callback: () => void) => () => void;
  showContextMenu: (payload: ContextMenuPayload) => void;
  onContextMenuAction: (
    callback: (action: ContextMenuAction) => void
  ) => () => void;
  printToPDF: (args: {
    html: string;
    stylesheet?: string;
  }) => Promise<IPCResult<Uint8Array>>;
};

export type PersonalizationAPI = {
  setTheme: (theme: Theme) => Promise<void>;
  getTheme: () => Promise<Theme>;
  getSystemTheme: () => Promise<Exclude<Theme, 'system'>>;
  onSystemThemeUpdate: (callback: (theme: ResolvedTheme) => void) => () => void;
  setUIAppearance: (uiAppearance: UIAppearancePreferences) => Promise<void>;
  getUIAppearance: () => Promise<UIAppearancePreferences>;
  setEditorAppearance: (
    editorAppearance: EditorAppearancePreferences
  ) => Promise<void>;
  getEditorAppearance: () => Promise<EditorAppearancePreferences>;
  setExportTemplates: (
    exportTemplates: ExportTemplatePreferences
  ) => Promise<void>;
  getExportTemplates: () => Promise<ExportTemplatePreferences>;
};

export type AuthAPI = {
  setUsername: (username: Username | null) => Promise<void>;
  setEmail: (email: Email | null) => Promise<void>;
  getInfo: () => Promise<{
    username: Username | null;
    email: Email | null;
    githubUserInfo: GithubUserInfo | null;
  }>;
  githubAuthUsingDeviceFlow: () => Promise<GithubUserInfo>;
  onDeviceVerificationInfoAvailable: (
    callback: (verificationInfo: GithubDeviceFlowVerificationInfo) => void
  ) => UnregisterListenerFn;
  cancelGithubDeviceFlowAuth: () => Promise<void>;
  disconnectFromGithub: () => Promise<void>;
};

export type ProjectStoreManagerAPI = {
  openOrCreateProject: (
    args: OpenOrCreateProjectArgs
  ) => Promise<
    Pick<
      OpenOrCreateProjectResult,
      | 'projectId'
      | 'directory'
      | 'currentBranch'
      | 'mergeConflictInfo'
      | 'remoteProjects'
    >
  >;
  openProjectById: (
    args: OpenProjectByIdArgs
  ) => Promise<
    Pick<
      OpenProjectByIdResult,
      'directory' | 'currentBranch' | 'mergeConflictInfo' | 'remoteProjects'
    >
  >;
};

export type FilesystemPromiseAPI = PromisifyEffects<FilesystemAPI>;

export type ProjectStoreChangesAPI = {
  subscribeToProjectContentChangeEvents: (
    args: ProjectContentChangeEventsArgs & { onEvent: () => void }
  ) => UnregisterListenerFn;
};

export type ProjectStorePromiseAPI = PromisifyEffects<
  Omit<ProjectStore, 'projectContentChangeEvents'>
> &
  ProjectStoreChangesAPI;

export type VersionControlSyncProvidersAPI = {
  getGithubUserRepositories: () => Promise<GithubRepositoryInfo[]>;
  getGithubRepositoryAccess: (
    remoteUrl: string
  ) => Promise<GithubRepositoryAccess>;
};

export { type RendererConfig } from './src/modules/config/browser';

declare global {
  // https://developer.mozilla.org/en-US/docs/Web/API/Keyboard_API
  interface KeyboardLayoutMap {
    get(key: string): string | undefined;
    has(key: string): boolean;
    readonly size: number;
    entries(): IterableIterator<[string, string]>;
    keys(): IterableIterator<string>;
    values(): IterableIterator<string>;
    forEach(
      callbackfn: (value: string, key: string, map: KeyboardLayoutMap) => void
    ): void;
  }

  interface Keyboard {
    getLayoutMap(): Promise<KeyboardLayoutMap>;
  }

  interface Navigator {
    readonly keyboard?: Keyboard;
  }

  type FontData = {
    family: string;
    fullName: string;
    postscriptName: string;
    style: string;
  };

  // https://developer.mozilla.org/en-US/docs/Web/API/Window/queryLocalFonts
  function queryLocalFonts(): Promise<FontData[]>;

  interface Window {
    electronAPI: ElectronAPI;
    config: RendererConfig;
    personalizationAPI: PersonalizationAPI;
    authAPI: AuthAPI;
    filesystemAPI: FilesystemPromiseAPI;
    projectStoreAPI: ProjectStorePromiseAPI;
    projectStoreManagerAPI: ProjectStoreManagerAPI;
    versionControlSyncProvidersAPI: VersionControlSyncProvidersAPI;
    wasmAPI: WasmAPI;
    // Used by /print and /preview pages for Paged.js rendering
    setContent: (args: { html: string; stylesheet?: string }) => Promise<void>;
  }
}
