import {FeatureCategory, TopicGroup, TopicId} from '../types/geography';

export const TOPIC_GROUPS: TopicGroup[] = [
  {
    id: 'erde',
    roman: 'I',
    title: 'Die Erde',
    focus: {center: [10, 15], zoom: 1},
    topics: [
      {
        id: 'erde',
        label: 'Kontinente, Ozeane & Pole',
        shortLabel: 'Die Erde',
        groupId: 'erde',
      },
    ],
  },
  {
    id: 'deutschland',
    roman: 'II',
    title: 'Deutschland',
    focus: {center: [10.4, 51.1], zoom: 9.5},
    topics: [
      {
        id: 'deutschland',
        label: 'Landschaften, Flüsse, Kanäle & Städte',
        shortLabel: 'Deutschland',
        groupId: 'deutschland',
      },
      {
        id: 'deutschland_laender',
        label: 'Bundesländer & Landeshauptstädte',
        shortLabel: 'Bundesländer',
        groupId: 'deutschland',
      },
    ],
  },
  {
    id: 'europa',
    roman: 'III',
    title: 'Europa',
    focus: {center: [13, 51], zoom: 3.1},
    topics: [
      {
        id: 'europa',
        label: 'Staaten, Hauptstädte, Gebirge & Flüsse',
        shortLabel: 'Europa',
        groupId: 'europa',
      },
    ],
  },
  {
    id: 'asien',
    roman: 'IV',
    title: 'Asien',
    focus: {center: [95, 40], zoom: 2.0},
    topics: [
      {
        id: 'asien_russland',
        label: '1. Russischer Kulturerdteil',
        shortLabel: 'Russ. Kulturerdteil',
        groupId: 'asien',
      },
      {
        id: 'asien_ost_suedost',
        label: '2. Ost- und Südostasien',
        shortLabel: 'Ost-/Südostasien',
        groupId: 'asien',
      },
      {
        id: 'asien_sued',
        label: '3. Südasien',
        shortLabel: 'Südasien',
        groupId: 'asien',
      },
    ],
  },
  {
    id: 'asien_afrika',
    roman: 'V',
    title: 'Asien / Afrika',
    focus: {center: [24, 8], zoom: 2.0},
    topics: [
      {
        id: 'orient',
        label: '1. Orient',
        shortLabel: 'Orient',
        groupId: 'asien_afrika',
      },
      {
        id: 'schwarzafrika',
        label: '2. Schwarzafrika',
        shortLabel: 'Schwarzafrika',
        groupId: 'asien_afrika',
      },
    ],
  },
  {
    id: 'amerika',
    roman: 'VI',
    title: 'Amerika',
    focus: {center: [-82, 12], zoom: 1.5},
    topics: [
      {
        id: 'lateinamerika',
        label: '1. Lateinamerika',
        shortLabel: 'Lateinamerika',
        groupId: 'amerika',
      },
      {
        id: 'angloamerika',
        label: '2. Angloamerika',
        shortLabel: 'Angloamerika',
        groupId: 'amerika',
      },
    ],
  },
  {
    id: 'australien',
    roman: 'VII',
    title: 'Australien und Ozeanien',
    focus: {center: [142, -26], zoom: 2.9},
    topics: [
      {
        id: 'australien_ozeanien',
        label: 'Australien, Neuseeland & Ozeanien',
        shortLabel: 'Australien/Ozeanien',
        groupId: 'australien',
      },
    ],
  },
];

export const ALL_TOPIC_IDS: TopicId[] = TOPIC_GROUPS.flatMap((g) =>
  g.topics.map((t) => t.id),
);

export const TOPIC_LABEL_MAP: Record<TopicId, string> = TOPIC_GROUPS.reduce(
  (acc, group) => {
    for (const topic of group.topics) {
      acc[topic.id] = `${group.roman}. ${group.title}${
        group.topics.length > 1 ? ` · ${topic.label}` : ''
      }`;
    }
    return acc;
  },
  {} as Record<TopicId, string>,
);

export const CATEGORY_LABELS: Record<FeatureCategory, string> = {
  land: 'Land / Staat',
  bundesland: 'Bundesland',
  stadt: 'Stadt',
  fluss: 'Fluss / Kanal',
  gebirge: 'Gebirge / Gipfel',
  gewaesser: 'Meer / See / Graben',
  region: 'Landschaft / Region',
  insel: 'Insel / Halbinsel',
};
