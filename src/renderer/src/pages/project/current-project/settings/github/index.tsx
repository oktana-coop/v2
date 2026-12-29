import * as Effect from 'effect/Effect';
import { pipe } from 'effect/Function';
import { useContext, useState } from 'react';

import { AuthContext } from '../../../../../../../modules/auth/browser';
import {
  buildGithubRepositoryId,
  type GithubRepositoryInfo,
  parseGithubUrlEffect,
  removeCredentialsFromRemoteUrl,
} from '../../../../../../../modules/infrastructure/version-control';
import { ProjectContext } from '../../../../../app-state';
import { Button } from '../../../../../components/actions/Button';
import { GithubHeading } from '../../../../shared/sync-providers/github/GithubHeading';
import { ReadOnlyRepositoryWarning } from '../../../../shared/sync-providers/github/ReadOnlyRepositoryWarning';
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

  const { remoteProject, addRemoteProject, openGithubAppInstallPage } =
    useContext(ProjectContext);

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
        {githubUserInfo ? (
          <>
            <div className="min-w-0 flex-auto">
              <GithubHeading>
                {remoteProject
                  ? 'GitHub Repository'
                  : 'Connect a GitHub repository'}
              </GithubHeading>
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
              <GithubHeading>GitHub</GithubHeading>
              <p>Connect to GitHub</p>
            </div>
            <Button onClick={connectToGithub}>Connect</Button>
          </>
        )}
      </div>
      {!remoteProject && selectedRepository && (
        <ReadOnlyRepositoryWarning
          access={selectedRepository.access}
          openInstallPage={openGithubAppInstallPage}
        />
      )}
      <GithubVerificationInfoDialog
        isOpen={!githubUserInfo && Boolean(githubDeviceFlowVerificationInfo)}
        onCancel={cancelConnectingToGithub}
      />
    </>
  );
};
