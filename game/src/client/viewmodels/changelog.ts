import { betaReleases } from '../../beta/releases.ts';
import type { ItemId } from '../../data/index.ts';

export interface ChangelogPanelBody {
  id: 'changelog';
  releases: readonly {
    version: string;
    date: string;
    title: string;
    itemId: ItemId;
    notes: readonly string[];
  }[];
}

/** Prepend each public release here. Several builds can ship together under one version. */
export const changelog: ChangelogPanelBody = {
  id: 'changelog',
  releases: import.meta.env?.MODE === 'beta' ? betaReleases : [
    {
      version: '1.0.850', date: 'Dec 7, 2026', title: 'First launch', itemId: 'bailing_can',
      notes: [
        'Portage launched at portage.sigouin.net. Explore the flooded valley on foot and by canoe, gather supplies and build a home on the water.',
      ],
    },
  ],
};
