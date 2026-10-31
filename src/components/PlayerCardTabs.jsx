import { paths } from '../routes.js';

export default function PlayerCardTabs({ route }) {
  return <nav className="player-card-tabs" aria-label="Oyuncu kartı işlemleri">{[
    [paths.annualCards, '1. Sabit sezon kartları', 'Tamamlanmış sezonun referans kartlarını oluşturun.'],
    [paths.dailyCards, '2. Günlük sezon içi veriler', 'Sabit kartlarla birlikte kullanılacak güncel veya geçmiş günlük durumları oluşturun.'],
    [paths.historicalCards, '3. Tarihsel veri setleri', 'Geçmiş sezonların oyuncu-gün kapsamını seçin ve kontrol edin.'],
  ].map(([path, label, description]) => <a key={path} href={route.href(path)} aria-current={route.path === path ? 'page' : undefined} onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); route.navigate(path);
  }}><strong>{label}</strong><span>{description}</span></a>)}</nav>;
}
