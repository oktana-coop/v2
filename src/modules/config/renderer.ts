import { buildConfig } from './build';
import { type RendererConfig } from './types';

export const resolveRendererConfig = ({
  syncServiceUrl,
}: {
  syncServiceUrl?: string;
}): RendererConfig => ({
  primaryRichTextRepresentation: buildConfig.primaryRichTextRepresentation,
  githubAppUrl: buildConfig.githubAppUrl,
  syncServiceUrl: syncServiceUrl ?? buildConfig.syncServiceUrl,
});
