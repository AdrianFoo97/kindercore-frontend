import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import APP from '../../App.tsx?raw';
import NAVBAR from '../../components/common/Navbar.tsx?raw';
import PLANNER_HOME from '../../pages/planner/home/PlannerHomePage.tsx?raw';
import PRIVACY from '../../pages/PrivacyPolicyPage.tsx?raw';
import TERMS from '../../pages/TermsOfServicePage.tsx?raw';
import SETUP from '../../pages/SetupAccountPage.tsx?raw';
import APPLY from '../../pages/ApplyPage.tsx?raw';
import JOIN from '../../pages/StaffJoinPage.tsx?raw';
import LANDING from '../../pages/LandingPage.tsx?raw';
import ENQUIRY_FORM from '../../pages/EnquiryFormPage.tsx?raw';
import LOGIN from '../../pages/LoginPage.tsx?raw';
import GUIDE_STYLES from '../../pages/operations/guideView/guidePageStyles.ts?raw';
import COST_ANALYSIS from '../../pages/analysis/operating-cost/OperatingCostAnalysisPage.tsx?raw';
import { safeTopPage, SCREEN_BELOW_STATUS_BAR } from '../../components/common/safeArea.js';
import { BELOW_TOP_BAR } from '../../components/common/navbarHeight.js';
import HOME from '../../pages/HomePage.tsx?raw';
import SOP_PROPOSE from '../../pages/operations/SopProposePage.tsx?raw';
import SOP_REVIEW from '../../pages/HrSopRevisionReviewPage.tsx?raw';

// iPhone Safari (iOS 26; the user, 2027-01-02): the staff top bar sat below the status bar with the page scrolling above
// it, and the tab capsule floated above Safari's toolbar with the page showing under it. Without `viewport-fit=cover`
// Safari keeps the page inside the safe area, so every env(safe-area-inset-*) the bars use is 0 and fixed bars can't reach
// the edges. With it, the page runs under the status bar and the toolbar, and whatever is stuck to the top on a phone must
// pad by the status bar's height itself. jsdom lays nothing out and knows no safe areas, so this reads the sources, like
// the app's other source-scanning tests.

const INDEX = readFileSync(resolve(__dirname, '../../../index.html'), 'utf8');
const SAFE_TOP = 'env(safe-area-inset-top)';
const PUBLIC_PAGES = {
  LoginPage: LOGIN, SetupAccountPage: SETUP, PrivacyPolicyPage: PRIVACY, TermsOfServicePage: TERMS,
  ApplyPage: APPLY, StaffJoinPage: JOIN, LandingPage: LANDING, EnquiryFormPage: ENQUIRY_FORM,
};

/** The viewport meta's settings, e.g. ["width=device-width", "initial-scale=1.0"]. */
function viewportSettings(html: string): string[] {
  const meta = html.match(/<meta\s+name="viewport"\s+content="([^"]*)"/);
  expect(meta, 'index.html has a viewport meta').not.toBeNull();
  return meta![1].split(',').map(s => s.trim());
}

/** The statement that starts with `start`, up to its semicolon. */
function statement(source: string, start: string): string {
  const at = source.indexOf(start);
  expect(at, start).toBeGreaterThanOrEqual(0);
  return source.slice(at, source.indexOf(';', at));
}

describe('iPhone Safari — the page reaches under the status bar and the toolbar, and what is stuck to the top pads for it', () => {
  it('lets the page run under the iPhone’s status bar and toolbar — index.html’s viewport has viewport-fit=cover, still at the device’s width and scale 1', () => {
    const settings = viewportSettings(INDEX);
    expect(settings).toContain('viewport-fit=cover');
    expect(settings).toEqual(expect.arrayContaining(['width=device-width', 'initial-scale=1.0']));
  });

  it('pads the phone’s sticky admin bar by the status bar’s height, and keeps that much more space under it', () => {
    // The wrapper that keeps the admin bar (or the Manager view's) stuck to the top while the page scrolls.
    const at = APP.indexOf("position: 'sticky', top: 0");
    expect(at, 'the sticky bar wrapper in App.tsx').toBeGreaterThanOrEqual(0);
    const wrapper = APP.slice(APP.lastIndexOf('{', at), APP.indexOf('}', at) + 1);
    expect(wrapper).toContain(SAFE_TOP);
    // What is stuck to the top: the staff bar's own space already has it; the Manager view's and the admin bar's too.
    const topSpace = statement(APP, 'const topSpace =');
    expect(topSpace.split(SAFE_TOP).length - 1, topSpace).toBeGreaterThanOrEqual(2);
    expect(topSpace).not.toMatch(/`\$\{NAVBAR_HEIGHT\}px`/);
  });

  it('starts the admin bar’s phone menu and its shade below the bar and the status bar, not under the status bar', () => {
    expect(NAVBAR).not.toMatch(/top: NAVBAR_HEIGHT\s*[,}]/);
    const drawer = NAVBAR.slice(NAVBAR.indexOf('Mobile drawer'), NAVBAR.indexOf('renderNavItems(true)'));
    expect(drawer.split(SAFE_TOP).length - 1, 'the shade and the menu panel').toBeGreaterThanOrEqual(2);
  });

  it('pads the Planner’s full-screen header, stuck to the top, by the status bar’s height', () => {
    const at = PLANNER_HOME.indexOf('<header');
    expect(at, 'the Planner home’s header').toBeGreaterThanOrEqual(0);
    const header = PLANNER_HOME.slice(at, PLANNER_HOME.indexOf('>', PLANNER_HOME.indexOf('}}', at)));
    expect(header).toMatch(/position: 'sticky'/);
    expect(header).toContain(SAFE_TOP);
  });
  it('starts a page outside the signed-in app below the status bar by its own top padding plus the bar’s height, still one screen tall', () => {
    expect(safeTopPage(40)).toEqual({ boxSizing: 'border-box', paddingTop: 'calc(40px + env(safe-area-inset-top))' });
    expect(safeTopPage()).toEqual({ boxSizing: 'border-box', paddingTop: 'calc(0px + env(safe-area-inset-top))' });
    expect(SCREEN_BELOW_STATUS_BAR).toBe('calc(100vh - env(safe-area-inset-top))');
  });

  it('starts every page outside the signed-in app — login, setting up an account, Privacy, Terms, Apply, Join and the enquiry pages — below the status bar, its own background filling the strip', () => {
    // Each page's root pads for the status bar itself, so its own background fills the strip (a wrapper around them left
    // a white strip and made every page scroll by an extra status-bar height).
    expect(APP, 'no wrapper route around the public pages').not.toContain('SafeTopLayout');
    for (const [name, source] of Object.entries(PUBLIC_PAGES)) {
      expect(source, name).toMatch(/import \{[^}]*\bsafeTopPage\b[^}]*\} from '\.\.\/components\/common\/safeArea\.js'/);
      expect(source, name).toMatch(/\.\.\.safeTopPage\(/);
    }
    // The enquiry pages' inner box is one screen tall less the status bar, so the page doesn't scroll by that much.
    for (const name of ['LandingPage', 'EnquiryFormPage'] as const) expect(PUBLIC_PAGES[name], name).toContain('minHeight: SCREEN_BELOW_STATUS_BAR');
  });

  it('sticks the public home page’s top bar below the status bar', () => {
    const at = HOME.indexOf('topBar: {');
    expect(at, 'the home page’s topBar style').toBeGreaterThanOrEqual(0);
    const topBar = HOME.slice(at, HOME.indexOf('}', at));
    expect(topBar).toMatch(/position: 'sticky'/);
    expect(topBar).toContain(SAFE_TOP);
  });

  it('places side panels and floating bars just below whatever is stuck to the top — on a phone that bar and the status bar, on a computer the 50 px admin bar', () => {
    // --sticky-top is the phone's topSpace, which counts the status bar (checked above); unset on a computer.
    expect(BELOW_TOP_BAR).toBe('var(--sticky-top, 50px)');
  });

  it('opens the Guides step drawer and its resume tab, the Guide proposal’s and HR’s review side panels, and the cost analysis’s floating bar below whatever is stuck to the top on a phone, status bar included', () => {
    const uses: [string, string, number][] = [
      ['SopProposePage', SOP_PROPOSE, 2], ['HrSopRevisionReviewPage', SOP_REVIEW, 2],
      ['guidePageStyles (step drawer and resume tab)', GUIDE_STYLES, 2], ['OperatingCostAnalysisPage (floating bar)', COST_ANALYSIS, 1],
    ];
    for (const [name, source, atLeast] of uses) {
      // A bare bar height (or a local copy of it) puts the panel under the status bar on a phone.
      expect(source, name).not.toMatch(/top: NAVBAR_HEIGHT\s*[,}]/);
      expect(source, name).not.toMatch(/NAVBAR_HEIGHT\s*=\s*50/);
      expect(source, name).toMatch(/import \{[^}]*\bBELOW_TOP_BAR\b[^}]*\} from '[./]+\/components\/common\/navbarHeight\.js'/);
      expect(source.split(/top: (?:`calc\(\$\{)?(?:topOffset \?\? )?BELOW_TOP_BAR\b/).length - 1, name).toBeGreaterThanOrEqual(atLeast);
    }
  });
});
