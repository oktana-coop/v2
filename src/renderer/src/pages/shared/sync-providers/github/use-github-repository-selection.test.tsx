import { act, renderHook, waitFor } from '@testing-library/react';
import { type ReactNode } from 'react';

import { AuthContext } from '../../../../../../modules/auth/browser';
import {
  type Branch,
  githubAppInstallations,
  type GithubRepositoryInfo,
  githubUserPermissions,
} from '../../../../../../modules/infrastructure/version-control';
import { useGithubRepositorySelection } from './use-github-repository-selection';

const notesWithoutApp: GithubRepositoryInfo = {
  id: 1,
  name: 'notes',
  fullName: 'alice/notes',
  private: false,
  defaultBranch: 'main' as Branch,
  cloneUrl: 'https://github.com/alice/notes.git',
  sshUrl: 'git@github.com:alice/notes.git',
  access: {
    userPermission: githubUserPermissions.WRITE,
    appInstallation: githubAppInstallations.NOT_INSTALLED,
  },
};

const notesWithApp: GithubRepositoryInfo = {
  ...notesWithoutApp,
  access: {
    userPermission: githubUserPermissions.WRITE,
    appInstallation: githubAppInstallations.INSTALLED,
  },
};

const stubGithubUserRepositories = () => {
  const getGithubUserRepositories =
    vi.fn<() => Promise<GithubRepositoryInfo[]>>();

  window.versionControlSyncProvidersAPI = {
    getGithubUserRepositories,
    getGithubRepositoryAccess: vi.fn(),
  };

  return getGithubUserRepositories;
};

const SignedInToGithub = ({ children }: { children: ReactNode }) => (
  <AuthContext.Provider
    value={{
      username: null,
      email: null,
      githubUserInfo: {
        username: 'alice',
        name: null,
        email: null,
        avatarUrl: '',
      },
      githubDeviceFlowVerificationInfo: null,
      setUsername: vi.fn(),
      setEmail: vi.fn(),
      connectToGithub: vi.fn(),
      cancelConnectingToGithub: vi.fn(),
      disconnectFromGithub: vi.fn(),
    }}
  >
    {children}
  </AuthContext.Provider>
);

const returnToWindow = () =>
  act(() => {
    window.dispatchEvent(new Event('focus'));
  });

describe('useGithubRepositorySelection', () => {
  it('updates the selected repository with what GitHub reports when the user returns to the window', async () => {
    const getGithubUserRepositories = stubGithubUserRepositories();
    getGithubUserRepositories
      .mockResolvedValueOnce([notesWithoutApp])
      .mockResolvedValue([notesWithApp]);

    const { result } = renderHook(
      () => useGithubRepositorySelection({ shouldLoadRepositories: true }),
      { wrapper: SignedInToGithub }
    );
    await waitFor(() =>
      expect(result.current.repositories).toEqual([notesWithoutApp])
    );
    act(() => result.current.selectRepository(notesWithoutApp.fullName));
    expect(result.current.selectedRepository).toEqual(notesWithoutApp);

    returnToWindow();

    await waitFor(() =>
      expect(result.current.selectedRepository).toEqual(notesWithApp)
    );
  });

  it('reports loading only until the repositories first arrive', async () => {
    const getGithubUserRepositories = stubGithubUserRepositories();
    getGithubUserRepositories.mockResolvedValue([notesWithoutApp]);

    const { result } = renderHook(
      () => useGithubRepositorySelection({ shouldLoadRepositories: true }),
      { wrapper: SignedInToGithub }
    );
    expect(result.current.isLoadingRepositories).toBe(true);

    await waitFor(() =>
      expect(result.current.isLoadingRepositories).toBe(false)
    );

    returnToWindow();
    expect(result.current.isLoadingRepositories).toBe(false);
  });

  it('reads the repositories only while asked to load them', async () => {
    const getGithubUserRepositories = stubGithubUserRepositories();
    getGithubUserRepositories.mockResolvedValue([notesWithoutApp]);

    const { result, rerender } = renderHook(
      ({ shouldLoadRepositories }) =>
        useGithubRepositorySelection({ shouldLoadRepositories }),
      {
        wrapper: SignedInToGithub,
        initialProps: { shouldLoadRepositories: false },
      }
    );
    returnToWindow();
    expect(getGithubUserRepositories).not.toHaveBeenCalled();

    rerender({ shouldLoadRepositories: true });
    await waitFor(() =>
      expect(result.current.repositories).toEqual([notesWithoutApp])
    );
    expect(getGithubUserRepositories).toHaveBeenCalledTimes(1);

    rerender({ shouldLoadRepositories: false });
    returnToWindow();
    expect(getGithubUserRepositories).toHaveBeenCalledTimes(1);
  });
});
