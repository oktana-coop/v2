import { type GithubRepositoryAccess } from '../../../../../../modules/infrastructure/version-control';
import {
  getRepositoryReadOnlyAccessDetails,
  isGithubAppNotInstalled,
} from '../../../../app-state';
import { Button } from '../../../../components/actions/Button';

export const ReadOnlyRepositoryWarning = ({
  access,
  openInstallPage,
}: {
  access: GithubRepositoryAccess;
  openInstallPage: () => void;
}) => {
  const details = getRepositoryReadOnlyAccessDetails(access);

  if (!details) {
    return null;
  }

  return (
    <div className="mt-4 space-y-2 border border-amber-200 bg-amber-50 p-4 text-left dark:border-amber-900 dark:bg-amber-950/30">
      <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
        {details.problem}
      </p>
      <p className="text-sm text-amber-800 dark:text-amber-200">
        The editor won&apos;t be able to push to it. {details.resolution}
      </p>
      {isGithubAppNotInstalled(access) && (
        <Button variant="outline" size="sm" onClick={openInstallPage}>
          Open Install Page
        </Button>
      )}
    </div>
  );
};
