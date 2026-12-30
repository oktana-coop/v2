import { render } from '@testing-library/react';

import {
  type Branch,
  githubAppInstallations,
  type GithubRepositoryAccess,
  type GithubRepositoryInfo,
  githubUserPermissions,
} from '../../../../../../modules/infrastructure/version-control';
import { RepositoryOptionContent } from './SelectRepository';

const createRepository = ({
  fullName,
  access,
}: {
  fullName: string;
  access: GithubRepositoryAccess;
}): GithubRepositoryInfo => ({
  id: 1,
  name: fullName.split('/')[1],
  fullName,
  private: false,
  defaultBranch: 'main' as Branch,
  cloneUrl: `https://github.com/${fullName}.git`,
  sshUrl: `git@github.com:${fullName}.git`,
  access,
});

const paper = createRepository({
  fullName: 'alice/paper',
  access: {
    userPermission: githubUserPermissions.WRITE,
    appInstallation: githubAppInstallations.INSTALLED,
  },
});
const notes = createRepository({
  fullName: 'alice/notes',
  access: {
    userPermission: githubUserPermissions.WRITE,
    appInstallation: githubAppInstallations.NOT_INSTALLED,
  },
});
const guidelines = createRepository({
  fullName: 'lab/guidelines',
  access: {
    userPermission: githubUserPermissions.READ,
    appInstallation: githubAppInstallations.UNKNOWN,
  },
});

const renderOptionContent = (repository: GithubRepositoryInfo) =>
  render(<RepositoryOptionContent repository={repository} />).container;

describe('RepositoryOptionContent', () => {
  it('shows more than the name only for the repositories that the editor cannot push to', () => {
    expect(renderOptionContent(notes)).toHaveTextContent(/^alice\/notes.+/);
    expect(renderOptionContent(guidelines)).toHaveTextContent(
      /^lab\/guidelines.+/
    );
    expect(renderOptionContent(paper)).toHaveTextContent(/^alice\/paper$/);
  });
});
