'use strict';

// Paste your TMDB API Read Access Token here.
// Keep the word Bearer space before your token.
const TMDB_TOKEN = 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJjZjhjNTgxOTFlZmQxODM1Y2NiMTMxODhhODQzZmMzNSIsIm5iZiI6MTc4MDU5NzQ2NC40ODYsInN1YiI6IjZhMjFjMmQ4YmFiMWZmZmMxYjgyNTU3YiIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.zNImzZdnQxlUKocwdmfZU20GmJ24cMsH4PVJ4DBVvFM';

const API_BASE = 'https://api.themoviedb.org/3';
const IMG_ORIGINAL = 'https://image.tmdb.org/t/p/original';
const IMG_POSTER = 'https://image.tmdb.org/t/p/w500';
const POSTER_FALLBACK = 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=500&h=750&fit=crop';

const genreAccent = {
  28: ['#d44b2f', '#12100f'],      // Action
  12: ['#c58a2a', '#101214'],      // Adventure
  16: ['#8e6ad8', '#111018'],      // Animation
  35: ['#d7a441', '#11110f'],      // Comedy
  80: ['#64748b', '#0d1117'],      // Crime
  18: ['#9b6a4f', '#11100f'],      // Drama
  27: ['#9f1d2e', '#100b0d'],      // Horror
  878: ['#2f80ed', '#0b1018'],     // Sci-Fi
  53: ['#6f7f8f', '#0d1014'],      // Thriller
  10749: ['#d65b8f', '#151014'],   // Romance
  14: ['#7c5cff', '#100f19']       // Fantasy
};

function setAccentFromMovie(movie) {
  const id = (movie.genre_ids && movie.genre_ids[0]) || (movie.genres && movie.genres[0]?.id);
  const pair = genreAccent[id] || ['#c8a96a', '#0f1117'];
  document.documentElement.style.setProperty('--accent', pair[0]);
  document.documentElement.style.setProperty('--accent-soft', `${pair[0]}33`);
  document.documentElement.style.setProperty('--ambient', pair[1]);
}


const state = {
  view: 'home',
  listType: 'trending',
  language: 'en',
  genre: '',
  page: 1,
  movies: [],
  genres: [],
  activeMovie: null,
  watchlist: safeJson('cineflow_tmdb_watchlist', []),
  passed: safeJson('cineflow_tmdb_passed', []),
  swipeList: [],
  swipeIndex: 0,
  searchTimer: null
};

const $ = (id) => document.getElementById(id);
const els = {
  grid: $('movieGrid'),
  search: $('searchInput'),
  language: $('languageSelect'),
  sort: $('sortSelect'),
  title: $('viewTitle'),
  count: $('resultCount'),
  pills: $('categoryPills'),
  watchCount: $('watchlistCount'),
  hero: $('heroSection'),
  heroTitle: $('heroTitle'),
  heroDescription: $('heroDescription'),
  heroOpen: $('heroOpenBtn'),
  heroWatch: $('heroWatchlistBtn'),
  loadMore: $('loadMoreBtn'),
  modal: $('movieModal'),
  modalBody: $('modalBody'),
  closeModal: $('closeModal'),
  swipeModal: $('swipeModal'),
  swipeBody: $('swipeCardContainer'),
  closeSwipe: $('closeSwipeModal'),
  pass: $('passBtn'),
  like: $('likeBtn'),
  surprise: $('surpriseMeBtn'),
  theme: $('themeToggle')
};

function safeJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

function saveWatchlist() {
  localStorage.setItem('cineflow_tmdb_watchlist', JSON.stringify(state.watchlist));
  localStorage.setItem('cineflow_tmdb_passed', JSON.stringify(state.passed));
}

function checkToken() {
  return TMDB_TOKEN && !TMDB_TOKEN.includes('PASTE_YOUR_TMDB');
}

async function tmdb(path, params = {}) {
  if (!checkToken()) {
    throw new Error('Please paste your TMDB Read Access Token in script.js');
  }

  const url = new URL(API_BASE + path);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== '' && value !== undefined && value !== null) {
      url.searchParams.set(key, value);
    }
  });

  const response = await fetch(url, {
    headers: {
      Authorization: TMDB_TOKEN,
      'Content-Type': 'application/json;charset=utf-8'
    }
  });

  if (!response.ok) {
    throw new Error(`TMDB error ${response.status}`);
  }

  return response.json();
}

function poster(movie) {
  return movie.poster_path ? IMG_POSTER + movie.poster_path : POSTER_FALLBACK;
}

function backdrop(movie) {
  return movie.backdrop_path ? IMG_ORIGINAL + movie.backdrop_path : poster(movie);
}

function titleOf(movie) {
  return movie.title || movie.name || 'Untitled';
}

function yearOf(movie) {
  return (movie.release_date || '').slice(0, 4) || 'N/A';
}

function ratingOf(movie) {
  return movie.vote_average ? movie.vote_average.toFixed(1) : 'N/A';
}

function genreNames(ids = []) {
  return ids.map(id => state.genres.find(g => g.id === id)?.name).filter(Boolean).slice(0, 3).join(', ');
}

function uniqueById(list) {
  const map = new Map();
  list.forEach(movie => map.set(movie.id, movie));
  return [...map.values()];
}

async function loadGenres() {
  const data = await tmdb('/genre/movie/list', { language: 'en-US' });
  state.genres = data.genres || [];
  renderGenres();
}

function renderGenres() {
  const items = [{ id: '', name: 'All' }, ...state.genres];
  els.pills.innerHTML = items.map(genre => `
    <button class="pill ${String(genre.id) === String(state.genre) ? 'active' : ''}" data-genre="${genre.id}">${genre.name}</button>
  `).join('');
}

function endpointForList() {
  if (state.listType === 'trending') return '/trending/movie/week';
  return `/movie/${state.listType}`;
}

async function loadMovies({ reset = true } = {}) {
  try {
    els.count.textContent = 'Loading movies...';
    if (reset) {
      state.page = 1;
      state.movies = [];
      els.grid.innerHTML = '';
    }

    const query = els.search.value.trim();
    let data;

    if (query) {
      data = await tmdb('/search/movie', {
        query,
        page: state.page,
        include_adult: false,
        language: 'en-US'
      });
    } else {
      data = await tmdb(endpointForList(), {
        page: state.page,
        language: 'en-US'
      });
    }

    let results = (data.results || []).filter(movie => movie.poster_path || movie.backdrop_path);

    if (state.language) {
      results = results.filter(movie => movie.original_language === state.language);
    }

    if (state.genre) {
      results = results.filter(movie => (movie.genre_ids || []).includes(Number(state.genre)));
    }

    state.movies = uniqueById([...state.movies, ...results]);
    renderMovies();
    renderHero();
  } catch (error) {
    showError(error.message);
  }
}

function renderMovies() {
  const list = state.view === 'watchlist' ? state.watchlist : state.movies;

  els.watchCount.textContent = state.watchlist.length;
  els.title.textContent = state.view === 'watchlist' ? 'My Watchlist' : titleForView();
  els.count.textContent = `${list.length} movie${list.length === 1 ? '' : 's'} loaded`;
  els.loadMore.style.display = state.view === 'watchlist' ? 'none' : 'inline-flex';

  document.querySelectorAll('.nav-link').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.nav === state.view || (state.view === 'home' && btn.dataset.nav === 'home'));
  });

  els.grid.innerHTML = list.length
    ? list.map(movieCard).join('')
    : `<div class="empty"><h3>No movies found</h3><p>Try another search, language, or genre.</p></div>`;
}

function titleForView() {
  const titles = {
    trending: 'Trending Movies',
    popular: 'Popular Movies',
    top_rated: 'Top Rated Movies',
    upcoming: 'Upcoming Movies',
    now_playing: 'Now Playing'
  };
  return els.search.value.trim() ? 'Search Results' : titles[state.listType] || 'Movies';
}

function movieCard(movie) {
  const saved = state.watchlist.some(item => item.id === movie.id);
  return `
    <article class="movie-card" data-id="${movie.id}">
      <div class="poster-wrap">
        <img src="${poster(movie)}" alt="${titleOf(movie)}" loading="lazy">
        <div class="card-actions">
          <span class="rating">★ ${ratingOf(movie)}</span>
          <button class="save-btn ${saved ? 'saved' : ''}" data-save="${movie.id}" title="Save movie">${saved ? '✓' : '+'}</button>
        </div>
      </div>
      <h3 class="movie-title">${titleOf(movie)}</h3>
      <p class="meta">${yearOf(movie)} • ${genreNames(movie.genre_ids)}</p>
    </article>`;
}

function renderHero() {
  const featured = state.movies.find(movie => movie.backdrop_path) || state.movies[0] || state.watchlist[0];
  if (!featured) return;

  state.activeMovie = featured;
  els.hero.style.setProperty('--hero-image', `url('${backdrop(featured)}')`);
  setAccentFromMovie(featured);
  els.heroTitle.textContent = titleOf(featured);
  els.heroDescription.textContent = featured.overview || 'A movie selected from TMDB live API.';
  els.heroWatch.textContent = state.watchlist.some(item => item.id === featured.id) ? '✓ In Watchlist' : '+ Watchlist';
}

async function openMovie(id) {
  try {
    const movie = await tmdb(`/movie/${id}`, {
      append_to_response: 'credits,videos',
      language: 'en-US'
    });

    const saved = state.watchlist.some(item => item.id === movie.id);
    const trailer = (movie.videos?.results || []).find(v => v.site === 'YouTube' && v.type === 'Trailer');
    const cast = (movie.credits?.cast || []).slice(0, 10);

    setAccentFromMovie(movie);
    els.modalBody.innerHTML = `
      <div class="detail-backdrop" style="background-image:url('${backdrop(movie)}')"></div>
      <div class="detail-hero">
        <img class="detail-poster" src="${poster(movie)}" alt="${titleOf(movie)}">
        <div class="detail-info">
          <h1>${titleOf(movie)}</h1>
          <p class="meta">${yearOf(movie)} • ★ ${ratingOf(movie)}/10 • ${movie.runtime || 'N/A'} min</p>
          <div class="tags">${(movie.genres || []).map(g => `<span class="tag">${g.name}</span>`).join('')}</div>
          <p>${movie.overview || 'No description available.'}</p>
          <button class="primary-btn" data-save="${movie.id}">${saved ? 'Remove from Watchlist' : '+ Add to Watchlist'}</button>
          ${trailer ? `<a class="ghost-btn" style="display:inline-block;margin-left:10px;text-decoration:none" target="_blank" href="https://www.youtube.com/watch?v=${trailer.key}">Watch Trailer</a>` : ''}
          <h2>Cast</h2>
          <div class="cast-row">
            ${cast.map(actor => `
              <div class="cast">
                <img src="${actor.profile_path ? IMG_POSTER + actor.profile_path : POSTER_FALLBACK}" alt="${actor.name}">
                <p><b>${actor.name}</b><br>${actor.character || ''}</p>
              </div>`).join('')}
          </div>
        </div>
      </div>`;

    els.modal.classList.add('active');
  } catch (error) {
    showError(error.message);
  }
}

function toggleSave(id) {
  const movie = [...state.movies, ...state.watchlist].find(item => String(item.id) === String(id)) || state.activeMovie;
  if (!movie) return;

  const exists = state.watchlist.some(item => item.id === movie.id);
  state.watchlist = exists ? state.watchlist.filter(item => item.id !== movie.id) : [...state.watchlist, movie];
  saveWatchlist();
  renderMovies();
  renderHero();
}

function openSwipe() {
  state.swipeList = state.movies.filter(movie =>
    !state.watchlist.some(item => item.id === movie.id) && !state.passed.includes(movie.id)
  );

  if (!state.swipeList.length) {
    state.passed = [];
    state.swipeList = [...state.movies];
  }

  state.swipeList.sort(() => Math.random() - 0.5);
  state.swipeIndex = 0;
  els.swipeModal.classList.add('active');
  showSwipe();
}

function showSwipe() {
  const movie = state.swipeList[state.swipeIndex];
  if (!movie) {
    els.swipeBody.innerHTML = `<div class="empty"><h3>That's all for now</h3><p>Load more movies and try again.</p></div>`;
    return;
  }

  els.swipeBody.innerHTML = `
    <div class="match-card">
      <img src="${poster(movie)}" alt="${titleOf(movie)}">
      <h3>${titleOf(movie)}</h3>
      <p class="meta">${yearOf(movie)} • ★ ${ratingOf(movie)}/10</p>
      <p>${movie.overview || ''}</p>
    </div>`;
}

function nextSwipe(liked) {
  const movie = state.swipeList[state.swipeIndex];
  if (!movie) return;

  if (liked && !state.watchlist.some(item => item.id === movie.id)) {
    state.watchlist.push(movie);
  }
  if (!liked && !state.passed.includes(movie.id)) {
    state.passed.push(movie.id);
  }

  saveWatchlist();
  state.swipeIndex += 1;
  renderMovies();
  showSwipe();
}

function showError(message) {
  els.grid.innerHTML = `<div class="empty"><h3>Something went wrong</h3><p>${message}</p><p>Check your token in script.js and run the project with localhost.</p></div>`;
  els.count.textContent = 'Error';
}


function setupCustomSelects() {
  document.querySelectorAll('.custom-select').forEach(select => {
    const input = document.getElementById(select.dataset.select);
    const btn = select.querySelector('.select-btn');
    const btnText = btn.querySelector('span');
    const options = select.querySelectorAll('.select-option');

    btn.addEventListener('click', () => {
      document.querySelectorAll('.custom-select.open').forEach(openSelect => {
        if (openSelect !== select) {
          openSelect.classList.remove('open');
          const openBtn = openSelect.querySelector('.select-btn');
          if (openBtn) openBtn.setAttribute('aria-expanded', 'false');
        }
      });

      const isOpen = select.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(isOpen));
    });

    options.forEach(option => {
      option.addEventListener('click', () => {
        input.value = option.dataset.value;
        btnText.textContent = option.textContent.trim();

        options.forEach(item => item.classList.remove('active'));
        option.classList.add('active');

        select.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');

        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('.custom-select')) {
      document.querySelectorAll('.custom-select.open').forEach(select => {
        select.classList.remove('open');
        const btn = select.querySelector('.select-btn');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      });
    }
  });
}

function setupEvents() {
  els.search.addEventListener('input', () => {
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => loadMovies({ reset: true }), 450);
  });

  els.language.addEventListener('change', e => {
    state.language = e.target.value;
    loadMovies({ reset: true });
  });

  els.sort.addEventListener('change', e => {
    state.listType = e.target.value;
    state.view = 'home';
    loadMovies({ reset: true });
  });

  els.pills.addEventListener('click', e => {
    const btn = e.target.closest('[data-genre]');
    if (!btn) return;
    state.genre = btn.dataset.genre;
    renderGenres();
    loadMovies({ reset: true });
  });

  els.loadMore.addEventListener('click', () => {
    state.page += 1;
    loadMovies({ reset: false });
  });

  els.grid.addEventListener('click', e => {
    const save = e.target.closest('[data-save]');
    if (save) {
      e.stopPropagation();
      toggleSave(save.dataset.save);
      return;
    }
    const card = e.target.closest('.movie-card');
    if (card) openMovie(card.dataset.id);
  });

  els.modalBody.addEventListener('click', e => {
    const save = e.target.closest('[data-save]');
    if (save) toggleSave(save.dataset.save);
  });

  els.closeModal.addEventListener('click', () => els.modal.classList.remove('active'));
  els.modal.addEventListener('click', e => { if (e.target === els.modal) els.modal.classList.remove('active'); });

  els.closeSwipe.addEventListener('click', () => els.swipeModal.classList.remove('active'));
  els.swipeModal.addEventListener('click', e => { if (e.target === els.swipeModal) els.swipeModal.classList.remove('active'); });
  els.pass.addEventListener('click', () => nextSwipe(false));
  els.like.addEventListener('click', () => nextSwipe(true));
  els.surprise.addEventListener('click', openSwipe);

  els.heroOpen.addEventListener('click', () => {
    if (state.activeMovie) openMovie(state.activeMovie.id);
  });
  els.heroWatch.addEventListener('click', () => {
    if (state.activeMovie) toggleSave(state.activeMovie.id);
  });

  els.theme.addEventListener('click', () => {
    document.body.classList.toggle('light');
    els.theme.textContent = document.body.classList.contains('light') ? '☀' : '☾';
  });

  document.querySelectorAll('.nav-link').forEach(btn => {
    btn.addEventListener('click', () => {
      const nav = btn.dataset.nav;
      if (nav === 'watchlist') {
        state.view = 'watchlist';
        renderMovies();
        return;
      }
      state.view = nav === 'home' ? 'home' : nav;
      state.listType = nav === 'home' ? 'trending' : nav;
      els.sort.value = state.listType;
      loadMovies({ reset: true });
    });
  });
}

async function init() {
  setupCustomSelects();
  setupEvents();
  els.watchCount.textContent = state.watchlist.length;

  if (!checkToken()) {
    showError('Please paste your TMDB Read Access Token in script.js first.');
    return;
  }

  await loadGenres();
  await loadMovies({ reset: true });
}

document.addEventListener('DOMContentLoaded', init);
