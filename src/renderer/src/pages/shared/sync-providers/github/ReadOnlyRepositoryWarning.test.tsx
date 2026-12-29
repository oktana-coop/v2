import { fireEvent, render, screen } from '@testing-library/react';

import {
  githubAppInstallations,
  type GithubRepositoryAccess,
  githubUserPermissions,
} from '../../../../../../modules/infrastructure/version-control';
import { ReadOnlyRepositoryWarning } from './ReadOnlyRepositoryWarning';

const renderWarning = (access: GithubRepositoryAccess) => {
  const openInstallPage = vi.fn();
  const { container } = render(
    <ReadOnlyRepositoryWarning
      access={access}
      openInstallPage={openInstallPage}
    />
  );

  return { container, openInstallPage };
};

describe('ReadOnlyRepositoryWarning', () => {
  it('offers to open the install page when the app is not installed on the repository', () => {
    const { openInstallPage } = renderWarning({
      userPermission: githubUserPermissions.WRITE,
      appInstallation: githubAppInstallations.NOT_INSTALLED,
    });

    fireEvent.click(screen.getByRole('button'));

    expect(openInstallPage).toHaveBeenCalledOnce();
  });

  it('warns a user who can only read the repository, without offering the install page', () => {
    const { container } = renderWarning({
      userPermission: githubUserPermissions.READ,
      appInstallation: githubAppInstallations.UNKNOWN,
    });

    expect(container).not.toBeEmptyDOMElement();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows nothing for a repository the editor can push to', () => {
    const { container } = renderWarning({
      userPermission: githubUserPermissions.WRITE,
      appInstallation: githubAppInstallations.INSTALLED,
    });

    expect(container).toBeEmptyDOMElement();
  });
});
