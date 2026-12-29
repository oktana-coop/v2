import { fireEvent, render, screen } from '@testing-library/react';

import {
  type Branch,
  githubAppInstallations,
  type GithubRepositoryAccess,
  type GithubRepositoryInfo,
  githubUserPermissions,
} from '../../../../../../modules/infrastructure/version-control';
import { SelectRepository } from './SelectRepository';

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

const openRepositoryList = () =>
  fireEvent.keyDown(screen.getByRole('button'), { key: 'ArrowDown' });

describe('SelectRepository', () => {
  it('shows more than the name only for the repositories that the editor cannot push to', async () => {
    render(
      <SelectRepository
        repositories={[paper, notes, guidelines]}
        onSelect={vi.fn()}
      />
    );

    openRepositoryList();

    expect(
      await screen.findByRole('option', { name: /notes/ })
    ).toHaveTextContent(/^alice\/notes.+/);
    expect(
      screen.getByRole('option', { name: /guidelines/ })
    ).toHaveTextContent(/^lab\/guidelines.+/);
    expect(screen.getByRole('option', { name: /paper/ })).toHaveTextContent(
      /^alice\/paper$/
    );
  });
});
