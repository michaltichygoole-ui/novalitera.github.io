const labels = {
  'Humor': ['Humor', 'Humor', 'Humour', 'Юмор'],
  'Social Science': ['Společenské vědy', 'Ciencias sociales', 'Sciences sociales', 'Общественные науки'],
  'Business & Economics': ['Podnikání a ekonomie', 'Empresa y economía', 'Entreprise et économie', 'Бизнес и экономика'],
  'Nature': ['Příroda', 'Naturaleza', 'Nature', 'Природа'],
  'Literary Collections': ['Literární sbírky', 'Colecciones literarias', 'Recueils littéraires', 'Литературные сборники'],
  'Political Science': ['Politologie', 'Ciencia política', 'Sciences politiques', 'Политология'],
  'Technology & Engineering': ['Technologie a inženýrství', 'Tecnología e ingeniería', 'Technologie et ingénierie', 'Технологии и инженерия'],
  'Computers': ['Informatika', 'Informática', 'Informatique', 'Информатика'],
  'Science': ['Věda', 'Ciencia', 'Sciences', 'Наука'],
  'Self-Help': ['Osobní rozvoj', 'Autoayuda', 'Développement personnel', 'Саморазвитие'],
  'Family & Relationships': ['Rodina a vztahy', 'Familia y relaciones', 'Famille et relations', 'Семья и отношения'],
};
export function genreLabel(lang, genre) {
  return labels[genre]?.[['cs', 'es', 'fr', 'ru'].indexOf(lang)] ?? genre;
}
