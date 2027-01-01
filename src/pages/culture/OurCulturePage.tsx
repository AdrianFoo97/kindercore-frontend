import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUpRightFromSquare, faSeedling, faSun } from '@fortawesome/free-solid-svg-icons';
import { fetchSettings } from '../../api/settings.js';
import { visionBannerIdOf } from '../../api/visionBanner.js';
import Segmented from '../../components/common/Segmented.js';
import { VisionBannerImg, useVisionBannerPhoto } from '../../components/common/VisionBannerPhoto.js';
import { iconFor } from '../../constants/coreValueIcons.js';
import { useFailedLoad } from '../../hooks/useFailedLoad.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { missionNumber, missionsOf, valueTile, visionOf, type Mission, type Vision } from '../../utils/companyProfile.js';
import { readCoreValues } from '../../utils/coreValues.js';
import type { CoreValue } from '../../types/index.js';
import { EmptyCard, LoadState, RC, RewardsFrame, SectionLabel, card, sectionGap } from '../rewards/rewardsUi.js';
import { STAFF, STAFF_RADIUS } from '../../components/common/staffTheme.js';

// Staff app → Home → Around school → Our culture (UI-CONVENTIONS §5 "Our culture"; user, 2026-12-30): the school's vision,
// missions and core values from Settings → Company (ADR 0070), read-only. English, or Chinese with the page's own EN | 中文
// switch (the only staff page with one; remembered on the device). In Chinese each item falls back to its English where
// it has no Chinese; mission titles stay English (one title is stored). The empty, loading and error words and the top
// bar are app chrome and stay English. A section with nothing is left out, heading too. Nothing on the page is tappable.

type Lang = 'en' | 'zh';
const LANG_KEY = 'kc.culture.lang';

const readLang = (): Lang => {
  try { return localStorage.getItem(LANG_KEY) === 'zh' ? 'zh' : 'en'; } catch { return 'en'; }
};
const storeLang = (lang: Lang) => {
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* private mode: this visit only */ }
};

/** Over this many characters the vision reads as a paragraph (smaller), not a headline — English / Chinese. */
// The words run over the icons, so the icons stay faint enough to keep them easy to read (designer, 2027-01-01).
const ICON_FADE = 0.12;
const LONG_VISION = 160;
const LONG_VISION_ZH = 60;
/** The page's one hero: deep violet to sky, white words (≥ 4.5 : 1 on every stop). */
const BANNER_GRADIENT = 'linear-gradient(135deg, #6d28d9 0%, #7c3aed 50%, #0369a1 100%)';
/** Where a mission row's hairline starts: past its 40 tile and the gap. */
const MISSION_RULE_INSET = 68;
/** A value tile's narrowest width in the grid: phone / wider. */
const VALUE_TILE_MIN_PHONE = 160;
const VALUE_TILE_MIN_WIDE = 200;
/** Chinese type: system CJK fonts after the system font; 700 at most (they have no 800 — the browser would smear a fake one). */
const ZH: React.CSSProperties = {
  fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", "Noto Sans CJK SC", sans-serif',
  lineBreak: 'strict',
};

/** The page's own words, in each language. */
const WORDS: Record<Lang, { title: string; vision: string; mission: string; values: string }> = {
  en: { title: 'Our culture', vision: 'Our vision', mission: 'Our mission', values: 'Our core values' },
  zh: { title: '我们的文化', vision: '我们的愿景', mission: '我们的使命', values: '我们的核心价值观' },
};

/** A piece of text in the chosen language: its Chinese when shown in Chinese and filled, else the English. */
const pick = (lang: Lang, en: string, zh: string | null | undefined): { text: string; zh: boolean } =>
  (lang === 'zh' && zh?.trim() ? { text: zh, zh: true } : { text: en, zh: false });

export default function OurCulturePage() {
  const settings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const load = useFailedLoad(settings);
  const { data } = settings;
  const [stored, setStored] = useState<Lang>(readLang);
  const { isMobile } = useIsMobile();
  if (!data) {
    return (
      <RewardsFrame title="Our culture">
        <LoadState loading={settings.isPending && !load.failed} error={load.failed} busy={load.retrying} onRetry={load.retry} what="the vision and values" />
      </RewardsFrame>
    );
  }
  const vision = visionOf(data.company_vision);
  const hasVision = vision.text.trim() !== '';
  const missions = missionsOf(data.company_missions);
  const values = readCoreValues(data.company_core_values) ?? [];
  if (!hasVision && !missions.length && !values.length) return <RewardsFrame title="Our culture"><NothingYet /></RewardsFrame>;

  const hasZh = (hasVision && !!vision.zh) || missions.some(m => !!m.zh) || values.some(v => !!v.nameZh);
  // With no Chinese anywhere, English whatever was stored (the stored choice is kept for when there is).
  const lang: Lang = hasZh ? stored : 'en';
  const words = WORDS[lang];
  const choose = (next: Lang) => { setStored(next); storeLang(next); };
  return (
    <RewardsFrame
      title={lang === 'zh' ? <span lang="zh" style={{ ...ZH, fontWeight: 700, lineHeight: 1.25 }}>{words.title}</span> : words.title}
      // No Chinese anywhere: no switch at all (the user's call, 2026-12-31), English shown.
      action={hasZh ? (
        <Segmented<Lang> label="Language" fit height={isMobile ? 44 : 32}
          isOn={k => k === lang} onPick={choose}
          options={[
            { key: 'en', text: 'EN', ariaLabel: 'English' },
            { key: 'zh', text: '中文', ariaLabel: '中文 Chinese', lang: 'zh' },
          ]} />
      ) : undefined}
    >
      {hasVision && <VisionCard vision={vision} lang={lang} imageId={visionBannerIdOf(data)} />}
      {missions.length > 0 && <Missions missions={missions} lang={lang} />}
      {values.length > 0 && <Values values={values} lang={lang} />}
    </RewardsFrame>
  );
}

function NothingYet() {
  const { isAdmin } = usePermissions();
  return (
    <EmptyCard line={(
      <>
        Your school hasn’t added its vision, mission or core values.
        {isAdmin && (
          <>
            {' '}Add them in{' '}
            <a href="/settings/company" target="_blank" rel="noopener noreferrer" style={{ color: RC.accent, fontWeight: 700 }}>
              Settings → Company <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden style={{ fontSize: 11 }} />
            </a>
          </>
        )}
      </>
    )}>
      Nothing here yet.
    </EmptyCard>
  );
}

/** A section heading in the chosen language (Chinese: 700, not 800). */
function Heading({ id, lang, children }: { id: string; lang: Lang; children: string }) {
  return (
    <SectionLabel id={id}>
      {lang === 'zh' ? <span lang="zh" style={{ ...ZH, fontWeight: 700, lineHeight: 1.35 }}>{children}</span> : children}
    </SectionLabel>
  );
}

/**
 * The vision banner: a deep card with white words. With a photo: the photo at 2 : 1 (drawn at once on the gradient, so
 * nothing jumps), then the words under it on the gradient — never over the photo. Without one, or while it loads or
 * after it failed: the gradient with a faded sun and seedling.
 */
function VisionCard({ vision, lang, imageId }: { vision: Vision; lang: Lang; imageId: string | null }) {
  const { isMobile } = useIsMobile();
  const headingId = useId();
  const { url, failed } = useVisionBannerPhoto(imageId);
  const withPhoto = !!imageId && !failed;
  const shown = pick(lang, vision.text.trim(), vision.zh);
  const pad = isMobile ? 20 : 24;
  const textStyle: React.CSSProperties = shown.zh
    ? (shown.text.length > LONG_VISION_ZH
      ? { ...ZH, fontSize: isMobile ? 17 : 18, fontWeight: 600, lineHeight: 1.7 }
      : { ...ZH, fontSize: isMobile ? 20 : 22, fontWeight: 700, lineHeight: 1.5 })
    : (shown.text.length > LONG_VISION
      ? { fontSize: isMobile ? 17 : 18, fontWeight: 700, lineHeight: 1.45 }
      : { fontSize: isMobile ? 22 : 24, fontWeight: 700, lineHeight: 1.3 });
  const words = (
    <>
      <h2 id={headingId} lang={lang} style={{
        margin: 0, color: '#ede9fe',
        ...(lang === 'zh'
          ? { ...ZH, fontSize: 13, fontWeight: 700, letterSpacing: '0.04em' }
          : { fontSize: 13, fontWeight: 800 }),
      }}>
        {WORDS[lang].vision}
      </h2>
      <p lang={shown.zh ? 'zh' : 'en'} style={{ margin: '8px 0 0', color: '#fff', whiteSpace: 'pre-line', overflowWrap: 'anywhere', ...textStyle }}>
        {shown.text}
      </p>
    </>
  );
  return (
    <section aria-labelledby={headingId} style={{ ...sectionGap, borderRadius: 16, overflow: 'hidden', position: 'relative', background: withPhoto ? undefined : BANNER_GRADIENT }}>
      {withPhoto ? (
        <>
          <div style={{ position: 'relative', aspectRatio: '2 / 1', background: BANNER_GRADIENT }}>
            {url && <VisionBannerImg url={url} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectPosition: 'center' }} />}
          </div>
          <div style={{ padding: pad, background: BANNER_GRADIENT }}>{words}</div>
        </>
      ) : (
        <div style={{ position: 'relative', padding: pad, minHeight: isMobile ? 168 : 200, boxSizing: 'border-box' }}>
          <FontAwesomeIcon icon={faSun} aria-hidden style={{ position: 'absolute', top: 16, right: 16, fontSize: isMobile ? 56 : 72, color: '#ffffff', opacity: ICON_FADE }} />
          <FontAwesomeIcon icon={faSeedling} aria-hidden style={{ position: 'absolute', bottom: 16, right: 24, fontSize: isMobile ? 48 : 64, color: '#fff', opacity: ICON_FADE }} />
          {/* The words run the card's full width, over the faint icons (the user, 2027-01-01). */}
          <div style={{ position: 'relative' }}>{words}</div>
        </div>
      )}
    </section>
  );
}

function Missions({ missions, lang }: { missions: Mission[]; lang: Lang }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} style={sectionGap}>
      <Heading id={headingId} lang={lang}>{WORDS[lang].mission}</Heading>
      <ul style={{ ...card, listStyle: 'none', margin: 0, padding: 0, overflow: 'hidden' }}>
        {missions.map((m, i) => {
          const shown = pick(lang, m.text, m.zh);
          return (
            <li key={i} style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', gap: 12, padding: 16 }}>
              {/* The hairline starts after the tile (16 + 40 + 12), as on other staff lists. */}
              {i > 0 && <span aria-hidden style={{ position: 'absolute', top: 0, left: MISSION_RULE_INSET, right: 0, height: 1, background: RC.hairline }} />}
              <span aria-hidden style={{
                width: 40, height: 40, borderRadius: STAFF_RADIUS.pill, background: STAFF.lilacSoft, color: STAFF.violet, flexShrink: 0,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              }}>
                {/* With no icon, its place in the list (BR-CO-22); hidden from screen readers, as the list already says "1 of 4". */}
                {m.icon ? <FontAwesomeIcon icon={iconFor(m.icon)} style={{ fontSize: 16 }} />
                  : <span style={{ fontSize: 17, fontWeight: 800, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{missionNumber(i)}</span>}
              </span>
              {/* At least the tile's height, words centred on it: a one-line mission sits level with its icon. */}
              <div style={{
                flex: 1, minWidth: 0, minHeight: 40, display: 'flex', flexDirection: 'column', justifyContent: 'center',
                overflowWrap: 'anywhere', whiteSpace: 'pre-line',
              }}>
                {/* The title is English only (the server stores one). */}
                {m.title && <div lang="en" style={{ fontSize: 16, fontWeight: 800, color: STAFF.plum, lineHeight: 1.3 }}>{m.title}</div>}
                <div lang={shown.zh ? 'zh' : 'en'} style={{
                  fontSize: 15, marginTop: m.title ? 2 : 0,
                  ...(shown.zh ? { ...ZH, fontWeight: 400, color: RC.sub, lineHeight: 1.7 } : { color: m.title ? RC.sub : RC.body, lineHeight: 1.45 }),
                }}>{shown.text}</div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Values({ values, lang }: { values: CoreValue[]; lang: Lang }) {
  const headingId = useId();
  const { isMobile } = useIsMobile();
  return (
    <section aria-labelledby={headingId} style={sectionGap}>
      <Heading id={headingId} lang={lang}>{WORDS[lang].values}</Heading>
      <ul style={{
        listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12,
        gridTemplateColumns: `repeat(auto-fill, minmax(${isMobile ? VALUE_TILE_MIN_PHONE : VALUE_TILE_MIN_WIDE}px, 1fr))`,
      }}>
        {values.map((v, i) => {
          const tile = valueTile(i);
          const shown = pick(lang, v.name, v.nameZh);
          return (
            <li key={v.id} style={{
              background: STAFF.card, borderRadius: STAFF_RADIUS.banner, padding: 16, minHeight: 76, boxSizing: 'border-box',
              display: 'flex', alignItems: 'center', gap: 12,
            }}>
              <span aria-hidden style={{
                width: 44, height: 44, borderRadius: STAFF_RADIUS.pill, background: tile.background, color: tile.color, flexShrink: 0,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <FontAwesomeIcon icon={iconFor(v.icon)} style={{ fontSize: 20 }} />
              </span>
              <div lang={shown.zh ? 'zh' : 'en'} style={{
                flex: 1, minWidth: 0, color: STAFF.plum, overflowWrap: 'anywhere',
                ...(shown.zh ? { ...ZH, fontSize: 16, fontWeight: 700, lineHeight: 1.4 } : { fontSize: 16, fontWeight: 800, lineHeight: 1.3 }),
              }}>{shown.text}</div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
