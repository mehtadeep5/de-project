# CineFlow TMDB API Version

This version loads movies live from TMDB API. It does not use `data.js` or any database.

## Setup

1. Open `script.js`.
2. Paste your TMDB **API Read Access Token** here:

```js
const TMDB_TOKEN = 'Bearer PASTE_YOUR_TMDB_READ_ACCESS_TOKEN_HERE';
```

Keep `Bearer ` before the token.

3. Run with localhost:

```bash
python -m http.server 8000
```

4. Open:

```text
http://localhost:8000
```

## Features

- Trending movies from TMDB
- Popular, Top Rated, Upcoming, Now Playing
- Search movies
- Genre filter
- Language filter
- Load more movies
- Movie details with cast and trailer
- Watchlist saved in localStorage
- No database required
