import { paths } from './routes.js';

export const cardWorkspaces = [
  { kind: 'annual', label: 'Sabit sezon kartları', manage: paths.annualCards, browse: paths.annualCardArchive,
    manageDescription: 'Tamamlanmış sezonun referans kartlarını üret.', browseDescription: 'Yayımlanmış sezon kartlarını incele.' },
  { kind: 'daily', label: 'Günlük kartlar', manage: paths.dailyCards, browse: paths.dailyCardArchive,
    manageDescription: 'Seçilen gün veya tarih aralığı için kart üret.', browseDescription: 'Kaydedilmiş günlük yayınları ve oyuncuları incele.' },
  { kind: 'historical', label: 'Tarihsel veri setleri', manage: paths.historicalCards, browse: paths.historicalCardArchive,
    manageDescription: 'Geçmiş sezonların oyuncu-gün verilerini üret.', browseDescription: 'Yayımlanmış veri setinden gün ve oyuncu seç.' },
];
export const cardWorkspace = path => cardWorkspaces.find(item => item.manage === path || item.browse === path);
export const isCardArchive = path => cardWorkspaces.some(item => item.browse === path);
export const isCardManagement = path => cardWorkspaces.some(item => item.manage === path);
