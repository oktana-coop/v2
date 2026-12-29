import {
  githubAppInstallations,
  type GithubRepositoryAccess,
  githubUserPermissions,
} from '../../../../../modules/infrastructure/version-control';
import { getRepositoryReadOnlyAccessDetails } from './github-repository-access';

describe('getRepositoryReadOnlyAccessDetails', () => {
  it('reports missing write access as the problem when the user can only read the repository', () => {
    const details = getRepositoryReadOnlyAccessDetails({
      userPermission: githubUserPermissions.READ,
      appInstallation: githubAppInstallations.UNKNOWN,
    });

    expect(details?.problem).toMatch(/write access/i);
  });

  it('reports a missing app as the problem when the user can write to the repository', () => {
    const details = getRepositoryReadOnlyAccessDetails({
      userPermission: githubUserPermissions.WRITE,
      appInstallation: githubAppInstallations.NOT_INSTALLED,
    });

    expect(details?.problem).toMatch(/\bapp\b/i);
  });

  it.each<[string, GithubRepositoryAccess]>([
    [
      'the user can write to it and the app is installed',
      {
        userPermission: githubUserPermissions.WRITE,
        appInstallation: githubAppInstallations.INSTALLED,
      },
    ],
    [
      'the app is unknown',
      {
        userPermission: githubUserPermissions.WRITE,
        appInstallation: githubAppInstallations.UNKNOWN,
      },
    ],
    [
      'nothing is known about it',
      {
        userPermission: githubUserPermissions.UNKNOWN,
        appInstallation: githubAppInstallations.UNKNOWN,
      },
    ],
  ])('gives no details when %s', (_, access) => {
    expect(getRepositoryReadOnlyAccessDetails(access)).toBeNull();
  });
});
