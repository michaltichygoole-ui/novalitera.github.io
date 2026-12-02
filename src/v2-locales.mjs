const keys = 'featured featuredIntro free freeIntro latest latestIntro discoverBook readFree annotation distributor bookLanguage releaseDate freeMarket catalogLead allBooks more seriesStore journalIntro journalEmpty journalOpen rss journalRelated journalBack catalogBack philosophy philosophyCopy source freeLabel'.split(' ');

const messages = {
  en: [
    'From the bookshelf', 'A selection from Novalitera’s digital editions.',
    'Read for free', 'Start a series with a full ebook available to read for free.',
    'Latest publications', 'The most recently published titles in this language.',
    'Discover the book', 'Read for free', 'About the book', 'Find on Google Play Books', 'Book language', 'Published',
    'Free on Google Play Books in the United States when verified on {date}. Availability may vary by country.',
    'Explore our series and find your next read by language, genre, or author.', 'Browse all books', 'Show more books', 'Series on Google Play Books',
    'Notes on books, reading and the ideas that travel between languages.', 'The Journal is awaiting its first publication.',
    'Explore the Journal', 'Subscribe via RSS', 'Related reading', 'Back to the Journal', 'Back to the catalog',
    'Why we publish', 'We publish digitally to make ideas easier to discover across languages. Our editions give readers distinct ways into a shared catalog, whether they come for a story, a fresh perspective, or a subject they want to understand.',
    'Description from Google Play Books', 'Free ebook',
  ],
  cs: [
    'Výběr z knihovny', 'Doporučené tituly z digitální knihovny Novalitera.',
    'Knihy zdarma', 'Začněte sérii celou e-knihou, kterou si můžete přečíst zdarma.',
    'Nejnovější publikace', 'Naposledy vydané tituly v tomto jazyce.',
    'Objevit knihu', 'Číst zdarma', 'O knize', 'Najít v Knihách Google Play', 'Jazyk knihy', 'Vydáno',
    'Dostupnost zdarma v Knihách Google Play byla ověřena pro USA dne {date}. V jiných zemích se může lišit.',
    'Prozkoumejte knižní série a vyberte si čtení podle jazyka, žánru nebo autora.', 'Prohlédnout všechny knihy', 'Zobrazit další knihy', 'Série v Knihách Google Play',
    'Texty o knihách, čtení a myšlenkách, které překračují jazykové hranice.', 'Journal zatím čeká na první publikaci.',
    'Prozkoumat Journal', 'Přihlásit se přes RSS', 'Související čtení', 'Zpět do Journalu', 'Zpět do katalogu',
    'Proč vydáváme knihy', 'Vydáváme digitálně, aby se myšlenky snáze dostaly ke čtenářům napříč jazyky. Naše edice nabízejí různé cesty do společné knihovny. Můžete přijít pro příběh, nový pohled nebo téma, kterému chcete porozumět.',
    'Anotace z Knih Google Play', 'E-kniha zdarma',
  ],
  es: [
    'Selección de la editorial', 'Una selección de la biblioteca digital de Novalitera.',
    'Libros gratuitos', 'Empieza una serie con un libro electrónico completo disponible gratis.',
    'Últimas publicaciones', 'Los títulos publicados más recientemente en este idioma.',
    'Descubrir el libro', 'Leer gratis', 'Sobre el libro', 'Encontrar en Google Play Libros', 'Idioma del libro', 'Publicado',
    'Gratis en Google Play Libros en Estados Unidos el {date}. La disponibilidad puede variar según el país.',
    'Explora nuestras series y elige tu próxima lectura por idioma, género o autor.', 'Ver todos los libros', 'Mostrar más libros', 'Serie en Google Play Libros',
    'Textos sobre libros, lectura e ideas que viajan entre idiomas.', 'La revista está a la espera de su primera publicación.',
    'Explorar la revista', 'Suscribirse por RSS', 'Lecturas relacionadas', 'Volver a la revista', 'Volver al catálogo',
    'Por qué publicamos', 'Publicamos en formato digital para facilitar el acceso a las ideas en distintos idiomas. Nuestras colecciones ofrecen distintas formas de explorar una biblioteca común, ya sea en busca de una historia, de una nueva perspectiva o de un tema que se desea comprender.',
    'Descripción de Google Play Libros', 'Ebook gratuito',
  ],
  fr: [
    'Sélection de la maison', 'Une sélection de la bibliothèque numérique de Novalitera.',
    'Livres gratuits', 'Commencez une série avec un livre numérique intégral disponible gratuitement.',
    'Dernières parutions', 'Les titres les plus récemment publiés dans cette langue.',
    'Découvrir le livre', 'Lire gratuitement', 'À propos du livre', 'Trouver sur Google Play Livres', 'Langue du livre', 'Publié',
    'Gratuit sur Google Play Livres aux États-Unis à la date du {date}. La disponibilité peut varier selon le pays.',
    'Explorez nos séries et choisissez votre prochaine lecture par langue, genre ou auteur.', 'Voir tous les livres', 'Afficher plus de livres', 'Série sur Google Play Livres',
    'Des textes sur les livres, la lecture et les idées qui voyagent d’une langue à l’autre.', 'Le Journal attend sa première publication.',
    'Découvrir le Journal', 'S’abonner au flux RSS', 'Lectures associées', 'Retour au Journal', 'Retour au catalogue',
    'Pourquoi nous publions', 'Nous publions au format numérique pour faciliter la circulation des idées entre les langues. Nos collections offrent différentes portes d’entrée vers une bibliothèque commune, que l’on cherche une histoire, un regard neuf ou un sujet à mieux comprendre.',
    'Description de Google Play Livres', 'Ebook gratuit',
  ],
  ru: [
    'Выбор издательства', 'Избранные книги из цифровой библиотеки Novalitera.',
    'Бесплатные книги', 'Начните серию с полной электронной книги, доступной бесплатно.',
    'Новые публикации', 'Последние книги, опубликованные на этом языке.',
    'Открыть книгу', 'Читать бесплатно', 'О книге', 'Найти в Google Play Книгах', 'Язык книги', 'Опубликовано',
    'Бесплатный доступ в Google Play Книгах подтверждён для США на {date}. Доступность может отличаться в других странах.',
    'Знакомьтесь с сериями и выбирайте книги по языку, жанру или автору.', 'Смотреть все книги', 'Показать ещё книги', 'Серия в Google Play Книгах',
    'Тексты о книгах, чтении и идеях, которые путешествуют между языками.', 'Журнал ждёт своей первой публикации.',
    'Перейти в журнал', 'Подписаться через RSS', 'Читайте также', 'Вернуться в журнал', 'Вернуться в каталог',
    'Зачем мы издаём книги', 'Мы публикуем книги в цифровом формате, чтобы идеи легче находили читателей на разных языках. Наши коллекции предлагают разные пути в общую библиотеку для тех, кто ищет историю, новый взгляд или хочет разобраться в интересующей теме.',
    'Описание из Google Play Книг', 'Бесплатная книга',
  ],
};

export const v2 = Object.fromEntries(Object.entries(messages).map(([lang, values]) => {
  if (keys.length !== values.length) throw new Error(`Incomplete v2 translation: ${lang}`);
  return [lang, Object.fromEntries(keys.map((key, index) => [key, values[index]]))];
}));
