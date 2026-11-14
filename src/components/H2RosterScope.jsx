export default function H2RosterScope({ version }) {
  if (version === 'quarter-roster-v2') return <p className="form-help">Kadro, Q1 ve Q2 kaynak listelerinden belirlenir. İlk yarıda 0:00 oynayan uygun yedekler dahildir.</p>;
  if (!version || version === 'legacy-quarter-rows') return <p className="form-help"><strong>Eski kaynakla kontrol koşusu.</strong> Bu arşivde maç boyunca süre almayan uygun yedeklerin kayıtları eksikti. H1’i 0:00 olan oyuncuları ve kadro koşullarını incelemek için “Çeyrek kadrosu” başlıklı güncel raporu aç.</p>;
  return <p className="form-help">Bu raporda kadro kaynağı <code>{version}</code> olarak kaydedildi.</p>;
}
