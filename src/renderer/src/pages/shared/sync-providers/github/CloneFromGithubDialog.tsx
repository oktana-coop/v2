import { useContext } from 'react';

import { AuthContext } from '../../../../../../modules/auth/browser';
import {
  CloneFromGithubModalContext,
  ProjectContext,
} from '../../../../app-state';
import { Button } from '../../../../components/actions/Button';
import { Modal } from '../../../../components/dialogs/Modal';
import { GithubHeading } from './GithubHeading';
import { ReadOnlyRepositoryWarning } from './ReadOnlyRepositoryWarning';
import { SelectRepository } from './SelectRepository';
import { useGithubRepositorySelection } from './use-github-repository-selection';
import { GithubVerificationInfoDialog } from './VerificationInfoDialog';

export type CloneFromGithubDialogProps = {
  isOpen?: boolean;
  onCancel?: () => void;
};

export const CloneFromGithubDialog = ({
  isOpen,
  onCancel,
}: CloneFromGithubDialogProps) => {
  const {
    repositories,
    isLoadingRepositories,
    selectedRepository,
    selectRepository,
    clearSelectedRepository,
  } = useGithubRepositorySelection({ shouldLoadRepositories: Boolean(isOpen) });

  const {
    githubUserInfo,
    connectToGithub,
    githubDeviceFlowVerificationInfo,
    cancelConnectingToGithub,
  } = useContext(AuthContext);
  const { closeCloneFromGithubModal } = useContext(CloneFromGithubModalContext);
  const {
    openDirectory,
    notifyIfGithubRepositoryIsReadOnly,
    openGithubAppInstallPage,
  } = useContext(ProjectContext);

  const handlePrimaryAction = async () => {
    if (selectedRepository) {
      await openDirectory(selectedRepository.cloneUrl);
      closeCloneFromGithubModal();
      clearSelectedRepository();
      notifyIfGithubRepositoryIsReadOnly(selectedRepository.access);
    }
  };

  const handleCancel = () => {
    clearSelectedRepository();
    onCancel?.();
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={handleCancel}
        title="GitHub Integration"
        secondaryButton={
          <Button variant="plain" onClick={handleCancel}>
            Cancel
          </Button>
        }
        primaryButton={
          <Button
            onClick={handlePrimaryAction}
            disabled={!selectedRepository?.cloneUrl}
          >
            Select Local Folder
          </Button>
        }
      >
        {githubUserInfo ? (
          <>
            <GithubHeading>Connect a GitHub repository</GithubHeading>
            <SelectRepository
              repositories={repositories}
              selectedRepository={selectedRepository}
              isLoading={isLoadingRepositories}
              onSelect={selectRepository}
            />
          </>
        ) : (
          <div className="flex items-center gap-2">
            <div className="flex-auto">
              <GithubHeading>GitHub</GithubHeading>
              <p>Connect to GitHub</p>
            </div>
            <Button onClick={connectToGithub}>Connect</Button>
          </div>
        )}
        {selectedRepository && (
          <ReadOnlyRepositoryWarning
            access={selectedRepository.access}
            openInstallPage={openGithubAppInstallPage}
          />
        )}
      </Modal>
      <GithubVerificationInfoDialog
        isOpen={!githubUserInfo && Boolean(githubDeviceFlowVerificationInfo)}
        onCancel={cancelConnectingToGithub}
      />
    </>
  );
};
