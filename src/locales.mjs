const keys = 'editions catalog about heroLabel hero1 hero2 intro browse discover editionIntro catalogIntro language genre author all reset pending pendingNote noResults store aboutIntro privacy privacyText footer skip results series'.split(' ');

const copy = {
  en: [
    'Editions', 'Catalog', 'About', 'Independent digital publishing', 'Ideas without', 'borders.',
    'An international publisher exploring the worlds we share and the stories that take us somewhere new.',
    'Explore the catalog', 'Discover our editions', 'Five editions for curious readers.',
    'Find books by language, genre, or author. Explore the complete series on Google Play Books.',
    'Language', 'Genre', 'Author', 'All', 'Clear filters', 'Metadata pending verification',
    'The links below lead to the publisher’s series on Google Play Books. Books appear in the filters once their metadata is verified.',
    'No books match the selected filters.', 'View on Google Play Books',
    'NOVALITERA is an independent international digital publisher. Our five editions span society, children’s literature, nature, fiction, and knowledge.',
    'Privacy', 'This website uses no analytics, advertising cookies, or accounts. GitHub hosts the site and processes requests. External book links open Google Play Books, where Google’s privacy policy applies.',
    'Independent international publishing', 'Skip to content', 'Matching books', 'Book series',
  ],
  cs: [
    'Edice', 'Katalog', 'O nás', 'Nezávislé digitální nakladatelství', 'Myšlenky bez', 'hranic.',
    'Mezinárodní nakladatelství, které objevuje světy, jež sdílíme, a příběhy, které nás zavedou dál.',
    'Prozkoumat katalog', 'Objevit naše edice', 'Pět edic pro zvídavé čtenáře.',
    'Hledejte knihy podle jazyka, žánru nebo autora. Celé série najdete v Knihách Google Play.',
    'Jazyk', 'Žánr', 'Autor', 'Vše', 'Zrušit filtry', 'Metadata čekají na ověření',
    'Odkazy vedou na série nakladatelství v Knihách Google Play. Knihy se ve filtrech objeví po ověření jejich metadat.',
    'Vybraným filtrům neodpovídají žádné knihy.', 'Zobrazit v Knihách Google Play',
    'NOVALITERA je nezávislé mezinárodní digitální nakladatelství. Našich pět edic zahrnuje společnost, dětskou literaturu, přírodu, beletrii a poznání.',
    'Soukromí', 'Web nepoužívá analytiku, reklamní cookies ani uživatelské účty. Požadavky zpracovává hostitelská služba GitHub. Na externí odkazy do Knih Google Play se vztahují zásady ochrany soukromí společnosti Google.',
    'Nezávislé mezinárodní nakladatelství', 'Přejít k obsahu', 'Odpovídající knihy', 'Knižní série',
  ],
  es: [
    'Colecciones', 'Catálogo', 'Sobre nosotros', 'Editorial digital independiente', 'Ideas sin', 'fronteras.',
    'Una editorial internacional que explora los mundos que compartimos y las historias que nos llevan más allá.',
    'Explorar el catálogo', 'Descubrir las colecciones', 'Cinco colecciones para lectores curiosos.',
    'Busca libros por idioma, género o autor. Explora las series completas en Google Play Libros.',
    'Idioma', 'Género', 'Autor', 'Todos', 'Borrar filtros', 'Metadatos pendientes de verificación',
    'Los enlaces llevan a las series de la editorial en Google Play Libros. Los libros aparecerán en los filtros cuando se verifiquen sus metadatos.',
    'Ningún libro coincide con los filtros seleccionados.', 'Ver en Google Play Libros',
    'NOVALITERA es una editorial digital independiente e internacional. Sus cinco colecciones abarcan sociedad, literatura infantil, naturaleza, ficción y conocimiento.',
    'Privacidad', 'Este sitio no utiliza analítica, cookies publicitarias ni cuentas. GitHub aloja el sitio y procesa las solicitudes. Los enlaces a Google Play Libros se rigen por la política de privacidad de Google.',
    'Editorial internacional independiente', 'Ir al contenido', 'Libros encontrados', 'Series de libros',
  ],
  fr: [
    'Collections', 'Catalogue', 'À propos', 'Maison d’édition numérique indépendante', 'Des idées sans', 'frontières.',
    'Une maison d’édition internationale qui explore les mondes que nous partageons et les récits qui nous emmènent ailleurs.',
    'Explorer le catalogue', 'Découvrir les collections', 'Cinq collections pour les lecteurs curieux.',
    'Trouvez des livres par langue, genre ou auteur. Découvrez les séries complètes sur Google Play Livres.',
    'Langue', 'Genre', 'Auteur', 'Tout', 'Effacer les filtres', 'Métadonnées en attente de vérification',
    'Les liens mènent aux séries de la maison d’édition sur Google Play Livres. Les livres apparaîtront dans les filtres après vérification de leurs métadonnées.',
    'Aucun livre ne correspond aux filtres sélectionnés.', 'Voir sur Google Play Livres',
    'NOVALITERA est une maison d’édition numérique indépendante et internationale. Ses cinq collections couvrent la société, la littérature jeunesse, la nature, la fiction et le savoir.',
    'Confidentialité', 'Ce site n’utilise ni outils d’analyse, ni cookies publicitaires, ni comptes. GitHub héberge le site et traite les requêtes. Les liens vers Google Play Livres sont soumis à la politique de confidentialité de Google.',
    'Maison d’édition internationale indépendante', 'Aller au contenu', 'Livres correspondants', 'Séries de livres',
  ],
  ru: [
    'Коллекции', 'Каталог', 'О нас', 'Независимое цифровое издательство', 'Идеи без', 'границ.',
    'Международное издательство о мире, который мы делим, и историях, которые открывают новое.',
    'Смотреть каталог', 'Открыть коллекции', 'Пять коллекций для любознательных читателей.',
    'Ищите книги по языку, жанру или автору. Полные серии доступны в Google Play Книгах.',
    'Язык', 'Жанр', 'Автор', 'Все', 'Сбросить фильтры', 'Метаданные ожидают проверки',
    'Ссылки ведут на серии издательства в Google Play Книгах. Книги появятся в фильтрах после проверки метаданных.',
    'По выбранным фильтрам книги не найдены.', 'Смотреть в Google Play Книгах',
    'NOVALITERA — независимое международное цифровое издательство. Пять коллекций охватывают общество, детскую литературу, природу, художественную литературу и познание.',
    'Конфиденциальность', 'На сайте нет аналитики, рекламных файлов cookie и учётных записей. Сайт размещён на GitHub, который обрабатывает запросы. Для ссылок на Google Play Книги действует политика конфиденциальности Google.',
    'Независимое международное издательство', 'Перейти к содержанию', 'Найденные книги', 'Книжные серии',
  ],
};

export const languages = { en: 'English', cs: 'Čeština', es: 'Español', fr: 'Français', ru: 'Русский' };

const editionNames = ['Society', 'Kids', 'Nature', 'Fiction', 'Knowledge'];
const editionCopy = {
  en: ['People, cultures and the ideas that shape society.', 'Big adventures for young imaginations.', 'The living world and our place within it.', 'Invented worlds and unforgettable characters.', 'New perspectives on the things we want to understand.'],
  cs: ['Lidé, kultury a myšlenky, které utvářejí společnost.', 'Velká dobrodružství pro mladou fantazii.', 'Živý svět a naše místo v něm.', 'Vymyšlené světy a nezapomenutelné postavy.', 'Nové pohledy na věci, kterým chceme rozumět.'],
  es: ['Personas, culturas e ideas que dan forma a la sociedad.', 'Grandes aventuras para pequeñas imaginaciones.', 'El mundo vivo y nuestro lugar en él.', 'Mundos imaginarios y personajes inolvidables.', 'Nuevas perspectivas sobre lo que queremos comprender.'],
  fr: ['Les peuples, les cultures et les idées qui façonnent la société.', 'De grandes aventures pour les jeunes imaginations.', 'Le monde vivant et la place que nous y occupons.', 'Des mondes imaginaires et des personnages inoubliables.', 'De nouveaux regards sur ce que nous voulons comprendre.'],
  ru: ['Люди, культуры и идеи, которые формируют общество.', 'Большие приключения для юных фантазёров.', 'Живой мир и наше место в нём.', 'Вымышленные миры и незабываемые герои.', 'Новый взгляд на то, что мы хотим понять.'],
};

export const locales = Object.fromEntries(Object.entries(copy).map(([lang, labels]) => {
  if (labels.length !== keys.length) throw new Error(`Incomplete translation: ${lang}`);
  const editionCards = editionNames.map((name, i) => ({ name, description: editionCopy[lang][i] }));
  return [lang, { ...Object.fromEntries(keys.map((key, i) => [key, labels[i]])), editionCards }];
}));
