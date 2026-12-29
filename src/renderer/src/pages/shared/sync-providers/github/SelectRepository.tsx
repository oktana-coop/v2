import { useContext, useEffect, useState } from 'react';

import { AuthContext } from '../../../../../../modules/auth/browser';
import { GithubRepositoryInfo } from '../../../../../../modules/infrastructure/version-control';
import { getRepositoryReadOnlyAccessDetails } from '../../../../app-state';
import {
  Listbox,
  ListboxDescription,
  ListboxLabel,
  ListboxOption,
} from '../../../../components/inputs/Listbox';

export const SelectRepository = ({
  onSelect,
}: {
  onSelect: (repository: GithubRepositoryInfo) => void;
}) => {
  const [githubRepositories, setGithubRepositories] = useState<
    GithubRepositoryInfo[]
  >([]);

  const { githubUserInfo } = useContext(AuthContext);

  const handleSelect = (value: string) => {
    const repository = githubRepositories.find(
      (repo) => repo.fullName === value
    );
    if (repository) {
      onSelect(repository);
    }
  };

  useEffect(() => {
    const fetchRepositories = async () => {
      const repos =
        await window.versionControlSyncProvidersAPI.getGithubUserRepositories();
      setGithubRepositories(repos);
    };

    if (githubUserInfo) {
      fetchRepositories();
    }
  }, [githubUserInfo]);

  return (
    <div className="max-w-md">
      <Listbox
        placeholder="Select GitHub repository&hellip;"
        name="github-repository-select"
        onChange={handleSelect}
      >
        {githubRepositories.map(({ fullName, access }) => {
          const readOnlyAccessDetails =
            getRepositoryReadOnlyAccessDetails(access);

          return (
            <ListboxOption
              key={fullName}
              value={fullName}
              className="max-w-2xl"
            >
              <ListboxLabel>{fullName}</ListboxLabel>
              {readOnlyAccessDetails && (
                <ListboxDescription>
                  {readOnlyAccessDetails.label}
                </ListboxDescription>
              )}
            </ListboxOption>
          );
        })}
      </Listbox>
    </div>
  );
};
