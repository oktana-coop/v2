import { GithubRepositoryInfo } from '../../../../../../modules/infrastructure/version-control';
import { getRepositoryReadOnlyAccessDetails } from '../../../../app-state';
import {
  Listbox,
  ListboxDescription,
  ListboxLabel,
  ListboxOption,
} from '../../../../components/inputs/Listbox';

export const SelectRepository = ({
  repositories,
  onSelect,
}: {
  repositories: GithubRepositoryInfo[];
  onSelect: (fullName: string) => void;
}) => (
  <div className="max-w-md">
    <Listbox
      placeholder="Select GitHub repository&hellip;"
      name="github-repository-select"
      onChange={onSelect}
    >
      {repositories.map(({ fullName, access }) => {
        const readOnlyAccessDetails =
          getRepositoryReadOnlyAccessDetails(access);

        return (
          <ListboxOption key={fullName} value={fullName} className="max-w-2xl">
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
