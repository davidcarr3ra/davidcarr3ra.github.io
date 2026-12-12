import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import './App.css';
import { VIEWS } from './content.js';
import { TypedView, useTypeOnce, useTypewriter } from './Typewriter.jsx';
import {
  PHONE_MAX_WIDTH,
  REPLAY_NAME,
  SCENE_READY,
  getTuneVersion,
  loweredCenter,
  loweredRadius,
  scene,
  subscribeTune,
  tune,
} from './Components/Scene/layout.js';
// DEPRECATED (2026-07-03): the Projects section is hidden from the frontend but
// intentionally kept for future re-enable. Do NOT delete Projects.jsx or this
// import. It was built for the old scrolling layout; to bring it back, port its
// copy into content.js as a view and add a nav link.
// import Projects from './Components/Projects/Projects.jsx';

// Three.js is heavy; load the particle sphere in a separate chunk.
const Scene = lazy(() => import('./Components/Scene/Scene.jsx'));
// layout sliders for local tuning; never part of the production build
const DevTuner = import.meta.env.DEV ? lazy(() => import('./DevTuner.jsx')) : null;

// not linked at the moment (the nav's Résumé link is hidden); kept for re-enable
const RESUME_URL =
  'https://drive.google.com/file/d/1YU0IWb3xLywHCHGLs0YSm47iU9_CeCOF/view';

const NAV = [
  { key: 'about', label: 'About' },
  { key: 'music', label: 'Music' },
  { key: 'bookshelf', label: 'Bookshelf' },
];

// Single-screen site: the sphere fills the viewport and the copy panel types in
// the current view. The view lives in the URL path (/about, /music, /bookshelf; / is
// just the name and sphere), switched with the History API so the page never
// reloads. The build writes a copy of index.html per view (about.html, which
// GitHub Pages serves for /about) plus 404.html for anything else
// (vite.config.js), so reloads and shared links work.
const pathFor = (view) => (view ? `/${view}` : '/');

function viewFromPath() {
  const key = window.location.pathname.replace(/^\/+|\/+$/g, '').replace(/\.html$/, '');
  return key in VIEWS ? key : null;
}

// Tidy the address on load: old #about / #bookshelf links become /about, and
// unknown paths become /.
function canonicalizeUrl() {
  const legacy = window.location.hash.slice(1);
  const view = legacy in VIEWS ? legacy : viewFromPath();
  const path = pathFor(view);
  if (window.location.pathname !== path || window.location.hash) {
    window.history.replaceState(null, '', path + window.location.search);
  }
}

const NAVIGATE = 'app:navigate';
function navigate(view) {
  const path = pathFor(view);
  if (window.location.pathname !== path) window.history.pushState(null, '', path);
  window.dispatchEvent(new Event(NAVIGATE));
}

// Same-tab clicks on internal links go through navigate(); modified clicks
// (new tab, etc.) fall through to the real href.
const linkTo = (view) => ({
  href: pathFor(view),
  onClick: (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(view);
  },
});

function usePathView() {
  const [view, setView] = useState(() => {
    canonicalizeUrl();
    return viewFromPath();
  });
  useEffect(() => {
    const onChange = () => setView(viewFromPath());
    window.addEventListener('popstate', onChange);
    window.addEventListener(NAVIGATE, onChange);
    return () => {
      window.removeEventListener('popstate', onChange);
      window.removeEventListener(NAVIGATE, onChange);
    };
  }, []);
  return view;
}

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

// Where the open-view sphere's top edge goes, as a fraction of the stage
// height: the tuned spot, or lower if the copy wouldn't fit above it (short
// screens, long views), so the copy never overlaps the sphere.
//
// The stage is normally the viewport. If the viewport is too short to hold the
// copy, the sphere and the footer one under the other (a phone on its side, a
// very small phone), the stage grows past it and the page scrolls: `stageHeight`
// is then its height in px, otherwise null.
function useStage(panel, view, isPhone, tuneVersion) {
  const tunedTop = loweredCenter(isPhone) - loweredRadius(isPhone);
  const [fit, setFit] = useState({ top: 0, stageHeight: null });
  useLayoutEffect(() => {
    const measure = () => {
      const el = panel.current;
      if (!el || !view) return setFit({ top: 0, stageHeight: null });
      // the panel's height doesn't depend on the sphere, and neither does
      // what sits above it, so this can't feed back into itself
      const upper = el.parentElement;
      const above = upper.querySelector(window.innerWidth <= 1051 ? '.nav' : '.top');
      const footer = upper.parentElement.querySelector('.bottom');
      const css = getComputedStyle(el);
      const gap = parseFloat(css.getPropertyValue('--gap-y')) || 0;
      const inset = parseFloat(css.getPropertyValue('--inset-y')) || 0;
      // px from the top of the stage to the lowest the sphere's top edge can be
      const needed =
        above.getBoundingClientRect().bottom + window.scrollY + 2 * gap + el.offsetHeight;
      // under the sphere: a gap, the footer, the bottom inset
      const below = gap + footer.offsetHeight + inset;
      // the sphere's diameter is a fraction of the stage height, so solve
      // needed + diameter + below <= stage for the stage
      const minStage = Math.ceil((needed + below) / (1 - 2 * loweredRadius(isPhone)));
      const tall = minStage > window.innerHeight + 1;
      const stage = tall ? minStage : window.innerHeight;
      setFit((prev) => {
        const next = { top: needed / stage, stageHeight: tall ? minStage : null };
        return prev.top === next.top && prev.stageHeight === next.stageHeight ? prev : next;
      });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [panel, view, isPhone, tuneVersion]);
  return { sphereTop: Math.max(tunedTop, fit.top), stageHeight: fit.stageHeight };
}

// The name types itself in on page load, like the copy on unfoldlabs.xyz, at
// tune.nameCps, tune.nameDelay ms after the sphere starts (layout.js; changing
// either, or the dev panel's Replay button, types it again). A hidden full copy
// holds the centred line at its final width, so the letters land in place left
// to right instead of re-centring as they appear.
const NAME = 'David Carrera';

// If the sphere's chunk fails to load (network blip, blocker) or WebGL is
// unavailable, drop the sphere rather than let the error blank the whole page.
class SceneBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// True once the sphere has drawn its first frame, so the name and copy start
// typing together with its intro rather than ahead of it while its chunk is
// still downloading. Falls back after SCENE_WAIT ms (slow network, no WebGL).
const SCENE_WAIT = 1500;
function useSceneReady() {
  const [ready, setReady] = useState(scene.ready);
  useEffect(() => {
    if (ready) return;
    const go = () => setReady(true);
    window.addEventListener(SCENE_READY, go);
    const timer = setTimeout(go, SCENE_WAIT);
    return () => {
      window.removeEventListener(SCENE_READY, go);
      clearTimeout(timer);
    };
  }, [ready]);
  return ready;
}

function TypedName({ ready }) {
  const [replay, setReplay] = useState(0);
  useEffect(() => {
    const again = () => setReplay((n) => n + 1);
    window.addEventListener(REPLAY_NAME, again);
    return () => window.removeEventListener(REPLAY_NAME, again);
  }, []);
  const { chars, caret } = useTypeOnce(NAME, tune.nameCps, tune.nameDelay, replay, ready);
  return (
    <h1 className="name">
      <span className="sr-only">{NAME}</span>
      <span className="name-sizer" aria-hidden="true">
        {NAME}
      </span>
      <span className="name-typed" aria-hidden="true">
        {NAME.slice(0, chars)}
        {caret && <span className="caret" />}
      </span>
    </h1>
  );
}

const SOCIALS = [
  { label: 'X', href: 'https://twitter.com/davidcarr3ra' },
  { label: 'GitHub', href: 'https://github.com/davidcarr3ra' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/davidcarrera99/' },
];

export default function App() {
  const view = usePathView();
  const sceneReady = useSceneReady();
  // hold a directly loaded view (/about) until the sphere starts, too
  const typed = useTypewriter(sceneReady ? view : null);
  const isPhone = useMediaQuery(`(max-width: ${PHONE_MAX_WIDTH}px)`);
  const tuneVersion = useSyncExternalStore(subscribeTune, getTuneVersion); // re-render on tuning
  const panel = useRef(null);
  const { sphereTop, stageHeight } = useStage(panel, typed.view, isPhone, tuneVersion);

  // a stage taller than the viewport: let the page scroll (App.css, html.tall)
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('tall', stageHeight !== null);
    if (stageHeight === null) root.style.removeProperty('--stage-h');
    else root.style.setProperty('--stage-h', `${stageHeight}px`);
  }, [stageHeight]);

  return (
    <>
      <div className="scene" aria-hidden="true">
        <SceneBoundary>
          <Suspense fallback={null}>
            <Scene lowered={Boolean(view)} loweredCenter={sphereTop + loweredRadius(isPhone)} />
          </Suspense>
        </SceneBoundary>
      </div>

      {/* --sphere-top: where the lowered sphere's top edge sits, so the copy can
          centre itself between the name and the sphere */}
      <div className="overlay" style={{ '--sphere-top': sphereTop }}>
        <div className="upper">
          <header className="top">
            <a className="brand" {...linkTo(null)}>
              <TypedName ready={sceneReady} />
            </a>
          </header>

          <nav className="nav" aria-label="Primary">
            {NAV.map(({ key, label }) => (
              // toggles: clicking the open view's link closes it
              <a
                key={key}
                {...linkTo(view === key ? null : key)}
                aria-current={view === key ? 'page' : undefined}
              >
                {label}
              </a>
            ))}
            {/* Résumé link hidden (2026-12-11); to bring it back:
            <a href={RESUME_URL} target="_blank" rel="noopener noreferrer">
              Résumé
            </a> */}
          </nav>

          {/* the spacers split the free room above and below the copy by
              tune.textBias (0.5 = equidistant from the name and the sphere) */}
          <div className="spacer" style={{ flexGrow: tune.textBias }} />
          {/* hidden from screen readers only while it types / deletes, so they read
              the settled copy rather than every keystroke */}
          <main ref={panel} className="panel" aria-hidden={typed.caret || typed.view !== view}>
            {/* invisible full copies of every view, stacked: hold the panel at the
                tallest view's height, so the copy starts at the same spot in every
                view and the box doesn't drift as text types in */}
            <div className="panel-sizer" aria-hidden="true">
              {Object.keys(VIEWS).map((key) => (
                <div key={key}>
                  <TypedView view={key} chars={Infinity} caret={false} />
                </div>
              ))}
            </div>
            <div className="panel-text">
              <TypedView {...typed} />
            </div>
          </main>
          <div className="spacer" style={{ flexGrow: 1 - tune.textBias }} />
        </div>

        <footer className="bottom">
          {SOCIALS.map(({ label, href }) => (
            <a key={label} href={href} target="_blank" rel="noopener noreferrer">
              {label}
            </a>
          ))}
        </footer>
      </div>

      {DevTuner && (
        <Suspense fallback={null}>
          <DevTuner />
        </Suspense>
      )}
    </>
  );
}
