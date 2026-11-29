import type { Messages } from '../types'

// Textos da área "dashboard" — idioma en-GB. Chaves com prefixo "dash." (ver locales/README.md).
const messages: Messages = {
  'dash.nav.favorites': 'Favourites',
  'dash.subtitle': 'Find and organise your files in one place.',
  'dash.organize': 'Organise',
  'dash.hint.favorites': 'Favourites saved in this browser.',
  'dash.file.favoriteLabel': 'Favourite',
  'dash.file.unfavoriteAria': 'Remove {name} from favourites',
  'dash.file.favoriteAria': 'Add {name} to favourites',
  'dash.file.unfavoriteTitle': 'Remove from favourites',
  'dash.file.favoriteTitle': 'Add to favourites',
  'dash.empty.favorites.title': 'No favourites yet',
  'dash.modal.move.title': 'Organise your files',
  'dash.msg.favoritesLoad': 'Couldn\'t load the favourites saved in this browser.',
  'dash.msg.favoritesSave': 'Couldn\'t save favourites in this browser.',
}

export default messages
