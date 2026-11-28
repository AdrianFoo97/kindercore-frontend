import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft, faBullhorn, faCalendarCheck, faChevronDown, faChevronRight, faCircleCheck, faCircleExclamation, faFolderOpen, faPenToSquare, faPlus, faTrashCan, faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import { loadSavedTimetable, replaceBlocks, unpublishTimetable, type SavedTimetable } from '../../../api/planner.js';
import ConfirmDialog from '../../../components/common/ConfirmDialog.js';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import { useToast } from '../../../components/common/Toast.js';
import BranchPicker from '../../branches/BranchPicker.js';
import { useBranch } from '../../branches/useBranch.js';
import { PLANNER_WEEK, usePlannerData } from '../usePlannerData.js';
import { readOpenTimetable, writeOpenTimetable } from '../openTimetable.js';
import { ago, setupIssues, weekHealth, type SetupIssue, type WeekHealth } from './plannerHome.js';
import { resolveLandingPath, storedTeacherId } from '../../../utils/landingPath.js';
import PublishDialog from '../PublishDialog.js';
import { MAX_DRAFTS, draftLimitProblem, publishesOn } from '../publishing.js';

// Planner home — the first thing the Planner shows (full screen, its own tab).
// Answers three questions at a glance: what's live (the published timetable),
// what's in progress (the working copy in the editor and the drafts), and
// what to fix before planning (setup that stops Auto-plan). Everything opens
// in the editor at /tools/operations-planner/edit.

const C = {
  bg: '#f8fafc', card: '#fff', border: '#e2e8f0', text: '#0f172a', sub: '#334155', muted: '#64748b',
  primary: '#5a67d8', primaryLight: '#eef0fd', green: '#15803d', greenBg: '#dcfce7', amber: '#b45309', amberBg: '#fffbeb', red: '#b91c1c',
};
const EDITOR = '/tools/operations-planner/edit';

type Confirm = { title: string; message: string; label: string; destructive?: boolean; onConfirm: () => void | Promise<void> } | null;

export default function PlannerHomePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { branches, branchId, branchName, pick } = useBranch();
  const data = usePlannerData(branchId, msg => showToast(msg, 'error'));
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);
  // "Back" = the first page this person gets after login (not the website's home). Hidden when that's the Planner itself.
  const { data: startPath } = useQuery({ queryKey: ['landing-path', storedTeacherId()], queryFn: () => resolveLandingPath(storedTeacherId()), staleTime: Infinity });
  const showBack = !!startPath && !startPath.startsWith('/tools/operations-planner');
  useEffect(() => { document.title = `Planner${branchName ? ` · ${branchName}` : ''} — KinderTech`; }, [branchName]);

  const published = data.savedTimetables.find(t => t.status === 'published') ?? null;
  const scheduled = data.savedTimetables.filter(t => t.status === 'scheduled').sort((a, b) => (a.publishAt ?? '').localeCompare(b.publishAt ?? ''));
  const drafts = data.savedTimetables.filter(t => t.status === 'draft');
  const past = data.savedTimetables.filter(t => t.status === 'past');
  const limit = draftLimitProblem(drafts.length);
  const [publishing, setPublishing] = useState<SavedTimetable | null>(null);
  const [showPast, setShowPast] = useState(false);
  const open = readOpenTimetable(branchId);
  const openSaved = data.savedTimetables.find(t => t.id === open?.id) ?? null;
  const health = useMemo(() => weekHealth(data.blocks, data.everyBlock, data.allTeachers, data.classrooms, data.subjects), [data.blocks, data.everyBlock, data.allTeachers, data.classrooms, data.subjects]);
  const issues = useMemo(() => setupIssues(data.teachers, data.classrooms, data.subjects), [data.teachers, data.classrooms, data.subjects]);
  const refreshSaved = () => qc.invalidateQueries({ queryKey: ['saved-timetables', branchId] });

  /** Opening or starting a timetable replaces the working copy — say so when there's something in it. */
  const replacing = (title: string, label: string, go: () => Promise<void>) => {
    if (!data.blocks.length) { void go(); return; }
    setConfirm({ title, label, message: `It replaces the working copy in the editor (${data.blocks.length} block${data.blocks.length === 1 ? '' : 's'}${openSaved ? `, from “${openSaved.name}”` : ', not saved'}). Save it first if you need it.`, onConfirm: go });
  };
  const openTimetable = (t: SavedTimetable) => replacing(`Open “${t.name}”?`, 'Open', async () => {
    setBusy(true);
    try {
      await loadSavedTimetable(t.id, PLANNER_WEEK);
      writeOpenTimetable(branchId, { id: t.id, name: t.name });
      navigate(`${EDITOR}?t=${t.id}`);
    } catch { showToast('Couldn’t open that timetable.', 'error'); } finally { setBusy(false); }
  });
  const startNew = () => replacing('Start a new timetable?', 'Start new', async () => {
    if (!branchId) return;
    setBusy(true);
    try { await replaceBlocks(PLANNER_WEEK, branchId, []); writeOpenTimetable(branchId, null); navigate(EDITOR); }
    catch { showToast('Couldn’t start a new timetable.', 'error'); } finally { setBusy(false); }
  });
  const publish = (t: SavedTimetable) => setPublishing(t);
  const cancelSchedule = (t: SavedTimetable) => setConfirm({
    title: `Cancel the schedule for “${t.name}”?`, label: 'Cancel schedule',
    message: 'It goes back to the drafts and won’t be published by itself.',
    onConfirm: async () => { try { await unpublishTimetable(t.id); await refreshSaved(); showToast('Schedule cancelled'); } catch { showToast('Couldn’t cancel it.', 'error'); } },
  });
  const unpublish = (t: SavedTimetable) => setConfirm({
    title: `Unpublish “${t.name}”?`, label: 'Unpublish',
    message: `${branchName ?? 'This branch'} will have no published timetable until another is published. It goes back to the drafts.`,
    onConfirm: async () => { try { await unpublishTimetable(t.id); await refreshSaved(); showToast('Unpublished'); } catch { showToast('Couldn’t unpublish.', 'error'); } },
  });
  const remove = (t: SavedTimetable) => setConfirm({
    title: `Delete “${t.name}”?`, label: 'Delete', destructive: true,
    message: 'The saved timetable is deleted for good. The working copy in the editor stays as it is.',
    onConfirm: () => { data.deleteSaved(t.id); if (open?.id === t.id) writeOpenTimetable(branchId, null); },
  });

  return (
    <div style={{ minHeight: '100vh', background: C.bg, fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif', color: C.text }}>
      <header style={{ position: 'sticky', top: 0, zIndex: 10, background: C.card, borderBottom: `1px solid ${C.border}` }}>
        <div style={{ maxWidth: 1040, margin: '0 auto', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {showBack && <Link to={startPath!} title="Back to KinderTech" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '0 10px', borderRadius: 8, border: `1px solid ${C.border}`, color: C.sub, fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>
            <FontAwesomeIcon icon={faArrowLeft} style={{ fontSize: 11 }} /> KinderTech
          </Link>}
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Planner</h1>
          <BranchPicker branches={branches} value={branchId} onChange={pick} />
          <span style={{ flex: 1 }} />
          {limit && <span role="status" style={{ fontSize: 12, fontWeight: 600, color: C.amber }}>{limit}</span>}
          <button type="button" onClick={startNew} disabled={busy || !branchId || !!limit} title={limit ?? undefined}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 16px', borderRadius: 8, border: 'none', background: limit ? '#cbd5e1' : C.primary, color: '#fff', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: busy || limit ? 'default' : 'pointer', opacity: busy ? 0.6 : 1 }}>
            <FontAwesomeIcon icon={faPlus} /> New timetable
          </button>
        </div>
      </header>

      {data.loading ? (
        <div style={{ padding: 48, display: 'flex', justifyContent: 'center' }}><LoadingSpinner /></div>
      ) : (
        <main style={{ maxWidth: 1040, margin: '0 auto', padding: '24px 16px 48px', display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ flex: '2 1 520px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 24 }}>
            <Section title="Published">
              {published
                ? <PublishedCard t={published} branchName={branchName} onOpen={() => openTimetable(published)} onUnpublish={() => unpublish(published)} />
                : <PublishReminder branchName={branchName} hasDrafts={drafts.length > 0} />}
            </Section>

            {scheduled.length > 0 && (
              <Section title="Scheduled">
                <div style={{ background: C.card, border: `1px solid ${C.border}`, borderLeft: `4px solid #4338ca`, borderRadius: 12, overflow: 'hidden' }}>
                  {scheduled.map((t, i) => (
                    <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderTop: i ? `1px solid ${C.border}` : 'none', flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: 180 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 14, fontWeight: 600 }}>{t.name}</span>
                          <span style={{ padding: '1px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: '#e0e7ff', color: '#4338ca' }}>
                            <FontAwesomeIcon icon={faCalendarCheck} style={{ fontSize: 10, marginRight: 4 }} />{t.publishAt ? publishesOn(t.publishAt) : 'Scheduled'}
                          </span>
                        </div>
                        <div style={{ marginTop: 2, fontSize: 12, color: C.muted }}>{published ? `“${published.name}” stays live until then` : 'Goes live by itself on that day'} · {t.blockCount} blocks</div>
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button type="button" onClick={() => openTimetable(t)} disabled={busy} style={btn()}><FontAwesomeIcon icon={faFolderOpen} /> Open</button>
                        <button type="button" onClick={() => cancelSchedule(t)} disabled={busy} style={btn()}>Cancel schedule</button>
                      </div>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            <Section title="Working copy">
              <WorkingCopy health={health} blocks={data.blocks.length} from={openSaved} onContinue={() => navigate(openSaved ? `${EDITOR}?t=${openSaved.id}` : EDITOR)} />
            </Section>

            <Section title={`Drafts · ${drafts.length} of ${MAX_DRAFTS}`}>
              {drafts.length === 0
                ? <Empty text="No drafts yet." hint="Plan a week in the editor and save it — it shows up here." />
                : (
                  <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'hidden' }}>
                    {drafts.map((t, i) => (
                      <DraftRow key={t.id} t={t} first={i === 0} isOpen={open?.id === t.id} disabled={busy}
                        onOpen={() => openTimetable(t)} onPublish={() => publish(t)} onDelete={() => remove(t)} />
                    ))}
                  </div>
                )}
            </Section>
          </div>

          {past.length > 0 && (
            <div style={{ flexBasis: '100%', order: 3 }}>
              <button type="button" onClick={() => setShowPast(v => !v)} aria-expanded={showPast}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', background: 'none', padding: 0, fontSize: 13, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 0.4, cursor: 'pointer', fontFamily: 'inherit' }}>
                <FontAwesomeIcon icon={showPast ? faChevronDown : faChevronRight} style={{ fontSize: 10 }} /> Past · {past.length}
              </button>
              {showPast && (
                <div style={{ marginTop: 8, background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'hidden' }}>
                  {past.map((t, i) => (
                    <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', borderTop: i ? `1px solid ${C.border}` : 'none', flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: 180 }}>
                        <span style={{ fontSize: 14, color: C.sub }}>{t.name}</span>
                        <div style={{ fontSize: 12, color: C.muted }}>{t.publishedAt ? `Was published ${ago(t.publishedAt)}` : 'No longer live'} · {t.blockCount} blocks</div>
                      </div>
                      <button type="button" onClick={() => openTimetable(t)} disabled={busy} style={btn()}><FontAwesomeIcon icon={faFolderOpen} /> Open</button>
                      <button type="button" onClick={() => remove(t)} disabled={busy} aria-label={`Delete ${t.name}`} title="Delete" style={{ ...btn(), width: 32, padding: 0, justifyContent: 'center', color: C.red }}><FontAwesomeIcon icon={faTrashCan} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <aside style={{ flex: '1 1 280px', minWidth: 0 }}>
            <Section title="Before you plan">
              <SetupChecklist issues={issues} />
            </Section>
          </aside>
        </main>
      )}

      {publishing && (
        <PublishDialog name={publishing.name} branchName={branchName} current={published && published.id !== publishing.id ? published.name : null}
          onCancel={() => setPublishing(null)}
          onPublish={async at => { const id = publishing.id; setPublishing(null); if (await data.publish(id, at)) showToast(at ? publishesOn(at.toISOString()) : 'Published'); }} />
      )}
      {confirm && (
        <ConfirmDialog title={confirm.title} message={confirm.message} confirmLabel={confirm.label} destructive={confirm.destructive}
          onConfirm={() => { void confirm.onConfirm(); setConfirm(null); }} onCancel={() => setConfirm(null)} />
      )}
    </div>
  );
}

// ── Parts (module scope, so they don't remount on every render) ──

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section>
      <h2 style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: 0.4 }}>
        {title}{count != null && count > 0 && <span style={{ marginLeft: 6, fontWeight: 600 }}>{count}</span>}
      </h2>
      {children}
    </section>
  );
}

/** Nothing published — staff have no timetable to follow, so say so plainly (and how to fix it). */
function PublishReminder({ branchName, hasDrafts }: { branchName: string | null; hasDrafts: boolean }) {
  return (
    <div role="alert" style={{ padding: 16, borderRadius: 12, background: C.amberBg, border: '1px solid #fcd34d', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <FontAwesomeIcon icon={faTriangleExclamation} style={{ color: C.amber, marginTop: 3 }} />
      <div>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{branchName ?? 'This branch'} has no published timetable.</div>
        <div style={{ marginTop: 4, fontSize: 13, color: C.sub }}>
          {hasDrafts ? 'Pick the draft that’s ready and press Publish (now, or on a date) — only one timetable is published per branch.' : 'Plan the week (Auto-plan helps), then press Publish in the editor.'}
        </div>
      </div>
    </div>
  );
}

function Empty({ text, hint }: { text: string; hint: string }) {
  return (
    <div style={{ padding: 16, border: `1px dashed ${C.border}`, borderRadius: 12, background: C.card }}>
      <div style={{ fontSize: 14, fontWeight: 600 }}>{text}</div>
      <div style={{ marginTop: 4, fontSize: 13, color: C.muted }}>{hint}</div>
    </div>
  );
}

const btn = (primary = false): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '0 12px', borderRadius: 8,
  border: primary ? 'none' : `1px solid ${C.border}`, background: primary ? C.primary : C.card, color: primary ? '#fff' : C.text,
  fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
});

function PublishedCard({ t, branchName, onOpen, onUnpublish }: { t: SavedTimetable; branchName: string | null; onOpen: () => void; onUnpublish: () => void }) {
  return (
    <div style={{ padding: 16, background: C.card, border: `1px solid ${C.border}`, borderLeft: `4px solid ${C.green}`, borderRadius: 12, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
      <div style={{ flex: 1, minWidth: 200 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 16, fontWeight: 700 }}>{t.name}</span>
          <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: C.greenBg, color: C.green }}>
            <FontAwesomeIcon icon={faBullhorn} style={{ fontSize: 10, marginRight: 4 }} />Published
          </span>
        </div>
        <div style={{ marginTop: 4, fontSize: 13, color: C.muted }}>
          {branchName ?? 'This branch'}’s timetable · {t.blockCount} block{t.blockCount === 1 ? '' : 's'}{t.publishedAt ? ` · published ${ago(t.publishedAt)}` : ''}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={onOpen} style={btn(true)}><FontAwesomeIcon icon={faFolderOpen} /> Open</button>
        <button type="button" onClick={onUnpublish} style={btn()}>Unpublish</button>
      </div>
    </div>
  );
}

function WorkingCopy({ health, blocks, from, onContinue }: { health: WeekHealth; blocks: number; from: SavedTimetable | null; onContinue: () => void }) {
  if (!blocks) return <Empty text="The editor is empty." hint="Start a new timetable, or open a draft or the published one." />;
  const problems = [
    health.incomplete && `${health.incomplete} need a subject or teacher`,
    health.clashes && `${health.clashes} double-booked`,
    health.short.length && `${health.short.length} class${health.short.length === 1 ? '' : 'es'} short of lessons (${health.short.slice(0, 3).map(s => `${s.className} −${s.missing}`).join(', ')}${health.short.length > 3 ? '…' : ''})`,
  ].filter(Boolean) as string[];
  return (
    <div style={{ padding: 16, background: C.card, border: `1px solid ${C.border}`, borderRadius: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>{from ? `From “${from.name}”` : 'Not saved yet'}</div>
          <div style={{ marginTop: 4, fontSize: 13, color: C.muted }}>{health.lessons} lesson{health.lessons === 1 ? '' : 's'} planned · {blocks} block{blocks === 1 ? '' : 's'} in all</div>
        </div>
        <button type="button" onClick={onContinue} style={btn(true)}><FontAwesomeIcon icon={faPenToSquare} /> Continue editing</button>
      </div>
      <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {problems.length === 0
          ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: C.green }}><FontAwesomeIcon icon={faCircleCheck} /> Every lesson is complete, nothing double-booked, every class has its lessons.</span>
          : problems.map(p => (
            <span key={p} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: C.amber }}><FontAwesomeIcon icon={faCircleExclamation} /> {p}</span>
          ))}
      </div>
    </div>
  );
}

function DraftRow({ t, first, isOpen, disabled, onOpen, onPublish, onDelete }: { t: SavedTimetable; first: boolean; isOpen: boolean; disabled: boolean; onOpen: () => void; onPublish: () => void; onDelete: () => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderTop: first ? 'none' : `1px solid ${C.border}`, flexWrap: 'wrap' }}>
      <div style={{ flex: 1, minWidth: 180 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>{t.name}</span>
          {isOpen && <span style={{ padding: '1px 6px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: C.primaryLight, color: C.primary }}>In the editor</span>}
        </div>
        <div style={{ marginTop: 2, fontSize: 12, color: C.muted }}>{t.blockCount} block{t.blockCount === 1 ? '' : 's'} · saved {ago(t.updatedAt)}</div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={onOpen} disabled={disabled} style={btn()}><FontAwesomeIcon icon={faFolderOpen} /> Open</button>
        <button type="button" onClick={onPublish} disabled={disabled} style={btn()}><FontAwesomeIcon icon={faBullhorn} /> Publish</button>
        <button type="button" onClick={onDelete} disabled={disabled} aria-label={`Delete ${t.name}`} title="Delete"
          style={{ ...btn(), width: 32, padding: 0, justifyContent: 'center', color: C.red }}><FontAwesomeIcon icon={faTrashCan} /></button>
      </div>
    </div>
  );
}

function SetupChecklist({ issues }: { issues: SetupIssue[] }) {
  if (!issues.length) {
    return (
      <div style={{ padding: 16, background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <FontAwesomeIcon icon={faCircleCheck} style={{ color: C.green, marginTop: 2 }} />
        <div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>All set for planning.</div>
          <div style={{ marginTop: 2, fontSize: 13, color: C.muted }}>Every teacher has working hours and every class has its hours and subjects.</div>
        </div>
      </div>
    );
  }
  return (
    <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'hidden' }}>
      {issues.map((i, n) => (
        <div key={i.key} style={{ padding: '12px 16px', borderTop: n ? `1px solid ${C.border}` : 'none', background: C.amberBg }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <FontAwesomeIcon icon={faTriangleExclamation} style={{ color: C.amber, marginTop: 3, fontSize: 12 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: C.text }}>{i.text}</div>
              {i.names.length > 0 && <div style={{ marginTop: 2, fontSize: 12, color: C.muted }}>{i.names.slice(0, 5).join(', ')}{i.names.length > 5 ? ` and ${i.names.length - 5} more` : ''}</div>}
              <Link to={i.to} style={{ display: 'inline-block', marginTop: 6, fontSize: 13, fontWeight: 600, color: C.primary }}>{i.action} →</Link>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
