import { GithubRepositoryInfo } from '../../../../../../modules/infrastructure/version-control';
import { getRepositoryReadOnlyAccessDetails } from '../../../../app-state';
import {
  Combobox,
  ComboboxDescription,
  ComboboxLabel,
  ComboboxOption,
} from '../../../../components/inputs/Combobox';

export const RepositoryOptionContent = ({
  repository,
}: {
  repository: GithubRepositoryInfo;
}) => {
  const readOnlyAccessDetails = getRepositoryReadOnlyAccessDetails(
    repository.access
  );

  return (
    <>
      <ComboboxLabel>{repository.fullName}</ComboboxLabel>
      {readOnlyAccessDetails && (
        <ComboboxDescription>{readOnlyAccessDetails.label}</ComboboxDescription>
      )}
    </>
  );
};

export const SelectRepository = ({
  repositories,
  selectedRepository,
  isLoading,
  onSelect,
}: {
  repositories: GithubRepositoryInfo[];
  selectedRepository: GithubRepositoryInfo | null;
  isLoading: boolean;
  onSelect: (fullName: string | null) => void;
}) => (
  <div className="max-w-md">
    <Combobox
      aria-label="GitHub repository"
      placeholder={
        isLoading ? 'Loading repositories…' : 'Search GitHub repositories…'
      }
      immediate
      options={repositories}
      value={selectedRepository}
      by="fullName"
      displayValue={(repository) => repository?.fullName}
      onChange={(repository) => onSelect(repository?.fullName ?? null)}
    >
      {(repository) => (
        <ComboboxOption value={repository}>
          <RepositoryOptionContent repository={repository} />
        </ComboboxOption>
      )}
    </Combobox>
  </div>
);
