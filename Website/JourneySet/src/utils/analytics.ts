import { storage } from './storage';

/*
 * Google Analytics, only after the visitor says yes in the cookie banner.
 *
 * It counts two things: views of the public pages (the ones that pass a
 * canonicalPath to usePageMeta) and new sign-ups. Nothing is sent while the
 * planner, goals, calendar, settings or reset-password page is open.
 */
export type CookieChoice = 'granted' | 'denied';

const MEASUREMENT_ID = 'G-9WHNTP402C';
const CHOICE_KEY = 'journeyset:v1:analytics_consent';
/** Google's own off switch. While it's true, the tag sends nothing. */
const OFF_SWITCH = `ga-disable-${MEASUREMENT_ID}`;

/** Local and preview builds never count visits, so they don't ask either. */
export const analyticsAvailable = window.location.hostname === 'journeyset.vercel.app';

const readChoice = (): CookieChoice | null => {
  const saved = storage.load<unknown>(CHOICE_KEY, null);
  return saved === 'granted' || saved === 'denied' ? saved : null;
};

const flags = window as unknown as Record<string, unknown>;
let choice = analyticsAvailable ? readChoice() : null;
let publicPage: { path: string; title: string } | null = null;
let settingsOpen = false;
let requested = false;
let ready = false;

const listeners = new Set<() => void>();
const changed = () => listeners.forEach(listener => listener());

/** gtag.js reads `arguments` objects from the queue and ignores plain arrays. */
const gtag: (...args: unknown[]) => void = function () {
  const queue = (flags.dataLayer ??= []) as unknown[];
  // eslint-disable-next-line prefer-rest-params
  queue.push(arguments);
};

/** The page's address without anything private: only campaign tags are kept from the query. */
const cleanUrl = (path: string) => {
  const campaign = new URLSearchParams();
  new URLSearchParams(window.location.search).forEach((value, key) => {
    if (key.startsWith('utm_')) campaign.set(key, value);
  });
  const query = campaign.toString();
  return window.location.origin + path + (query && `?${query}`);
};

/** A referrer on this site could be a password-reset address, so only outside ones are passed on. */
const cleanReferrer = () =>
  document.referrer.startsWith(window.location.origin) ? `${window.location.origin}/` : document.referrer;

/**
 * The tag counts the open page by itself when it starts. Google's tags read the
 * address bar for that and can ignore settings made here, so the address is
 * cleaned first.
 */
const loadTag = (path: string) => {
  requested = true;
  const { hash, href } = window.location;
  if (href !== cleanUrl(path) + hash) window.history.replaceState(window.history.state, '', cleanUrl(path) + hash);
  gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  gtag('js', new Date());
  gtag('set', { page_referrer: cleanReferrer() });
  gtag('config', MEASUREMENT_ID, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const script = document.createElement('script');
  script.async = true;
  script.onload = () => {
    ready = true;
  };
  script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
  document.head.appendChild(script);
};

/** Turns sending on or off to match the choice and the page, and counts the page when it's on. */
const update = () => {
  const on = analyticsAvailable && choice === 'granted' && publicPage !== null;
  flags[OFF_SWITCH] = !on;
  if (!on || !publicPage) return;
  if (!requested) loadTag(publicPage.path);
  if (!ready) return; // The tag counts the page that's open when it starts.
  // `set` keeps these for the events Google's tag sends by itself.
  gtag('set', { page_location: cleanUrl(publicPage.path), page_title: publicPage.title });
  gtag('event', 'page_view');
};

const deleteCookies = () => {
  document.cookie.split('; ').forEach(cookie => {
    const name = cookie.split('=')[0];
    if (!name.startsWith('_ga')) return;
    ['', `; domain=${window.location.hostname}`].forEach(domain => {
      document.cookie = `${name}=; path=/; max-age=0${domain}`;
    });
  });
};

const applyChoice = (next: CookieChoice | null) => {
  const before = choice;
  choice = next;
  if (choice !== before) update();
  if (choice !== 'granted') deleteCookies();
  changed();
};

/** Called by usePageMeta when a public page opens. Returns the cleanup for when it closes. */
export const openPublicPage = (path: string, title: string) => {
  publicPage = { path, title };
  update();
  changed();
  return () => {
    publicPage = null;
    settingsOpen = false;
    update();
    changed();
  };
};

/** Counts a new account. No name, email or account id is sent. */
export const trackSignUp = () => {
  if (ready && choice === 'granted' && publicPage) gtag('event', 'sign_up', { method: 'email' });
};

export const chooseCookies = (next: CookieChoice) => {
  storage.save(CHOICE_KEY, next);
  settingsOpen = false;
  applyChoice(next);
};

/** Shows the banner again, so the choice can be changed. */
export const openCookieSettings = () => {
  settingsOpen = true;
  changed();
};

export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const getChoice = () => choice;
export const isSettingsOpen = () => settingsOpen;
export const isBannerOpen = () =>
  analyticsAvailable && publicPage !== null && (choice === null || settingsOpen);

if (analyticsAvailable) {
  // A choice made in another tab counts here too. `key` is null when all storage is cleared.
  window.addEventListener('storage', event => {
    if (event.key === CHOICE_KEY || event.key === null) applyChoice(readChoice());
  });
}
