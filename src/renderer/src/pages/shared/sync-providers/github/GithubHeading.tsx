import { GITHUB_COLOR } from '../../../../../../modules/auth/browser';
import { GithubIcon } from '../../../../components/icons';

export const GithubHeading = ({ children }: { children: React.ReactNode }) => (
  <p className="mb-1 flex items-center gap-2 font-semibold">
    <GithubIcon
      className={`flex-none text-[${GITHUB_COLOR}] dark:text-white`}
    />
    {children}
  </p>
);
