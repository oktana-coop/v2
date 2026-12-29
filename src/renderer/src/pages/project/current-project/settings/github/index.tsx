import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';
import { useContext, useState } from 'react';

import {
  AuthContext,
  GITHUB_COLOR,
} from '../../../../../../../modules/auth/browser';
import {
  buildGithubRepositoryId,
  type GithubRepositoryInfo,
  parseGithubUrlEffect,
  removeCredentialsFromRemoteUrl,
} from '../../../../../../../modules/infrastructure/version-control';
import { ProjectContext } from '../../../../../app-state';
import { Button } from '../../../../../components/actions/Button';
import { GithubIcon } from '../../../../../components/icons';
import { SelectRepository } from '../../../../shared/sync-providers/github/SelectRepository';
import { GithubVerificationInfoDialog } from '../../../../shared/sync-providers/github/VerificationInfoDialog';

const getRepositoryLabel = (url: string): string =>
  Effect.runSync(
    pipe(
      parseGithubUrlEffect(url),
      Effect.map(buildGithubRepositoryId),
      Effect.orElseSucceed(() => removeCredentialsFromRemoteUrl(url))
    )
  );

export const GithubProjectSettings = () => {
  const [selectedRepository, setSelectedRepository] =
    useState<GithubRepositoryInfo | null>(null);

  const {
    githubDeviceFlowVerificationInfo,
    githubUserInfo,
    connectToGithub,
    cancelConnectingToGithub,
  } = useContext(AuthContext);

  const { remoteProject, addRemoteProject } = useContext(ProjectContext);

  const handleSelectRepository = (repository: GithubRepositoryInfo) => {
    setSelectedRepository(repository);
  };

  const handleConnectSelectedRepository = () => {
    if (selectedRepository) {
      addRemoteProject(selectedRepository.cloneUrl);
      setSelectedRepository(null);
    }
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <GithubIcon
          className={`flex-initial text-[${GITHUB_COLOR}] dark:text-white`}
        />
        {githubUserInfo ? (
          <>
            <div className="flex-auto">
              <p className="mb-1 font-semibold">
                {remoteProject
                  ? 'GitHub Repository'
                  : 'Connect a GitHub repository'}
              </p>
              {remoteProject ? (
                <span>
                  Connected to{' '}
                  <strong>{getRepositoryLabel(remoteProject.url)}</strong>
                </span>
              ) : (
                <SelectRepository onSelect={handleSelectRepository} />
              )}
            </div>
            {!remoteProject && (
              <Button
                onClick={handleConnectSelectedRepository}
                disabled={!selectedRepository}
              >
                Connect
              </Button>
            )}
          </>
        ) : (
          <>
            <div className="flex-auto">
              <p className="mb-1 font-semibold">GitHub</p>
              <p>Connect to GitHub</p>
            </div>
            <Button onClick={connectToGithub}>Connect</Button>
          </>
        )}
      </div>
      <GithubVerificationInfoDialog
        isOpen={!githubUserInfo && Boolean(githubDeviceFlowVerificationInfo)}
        onCancel={cancelConnectingToGithub}
      />
    </>
  );
};
