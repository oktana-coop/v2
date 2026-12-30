import { useContext, useEffect, useState } from 'react';

import { AuthContext } from '../../../../../../modules/auth/browser';
import { type GithubRepositoryInfo } from '../../../../../../modules/infrastructure/version-control';

export const useGithubRepositorySelection = ({
  shouldLoadRepositories,
}: {
  shouldLoadRepositories: boolean;
}) => {
  const [repositories, setRepositories] = useState<
    GithubRepositoryInfo[] | null
  >(null);
  const [selectedRepositoryName, setSelectedRepositoryName] = useState<
    string | null
  >(null);

  const { githubUserInfo } = useContext(AuthContext);

  useEffect(() => {
    if (!shouldLoadRepositories || !githubUserInfo) {
      return;
    }

    const loadRepositories = async () => {
      const loadedRepositories =
        await window.versionControlSyncProvidersAPI.getGithubUserRepositories();
      setRepositories(loadedRepositories);
    };

    loadRepositories();
    // What GitHub reports can change while the user is away from the window.
    window.addEventListener('focus', loadRepositories);

    return () => window.removeEventListener('focus', loadRepositories);
  }, [shouldLoadRepositories, githubUserInfo]);

  const selectedRepository =
    repositories?.find(({ fullName }) => fullName === selectedRepositoryName) ??
    null;

  return {
    repositories: repositories ?? [],
    isLoadingRepositories:
      shouldLoadRepositories &&
      Boolean(githubUserInfo) &&
      repositories === null,
    selectedRepository,
    selectRepository: setSelectedRepositoryName,
    clearSelectedRepository: () => setSelectedRepositoryName(null),
  };
};
