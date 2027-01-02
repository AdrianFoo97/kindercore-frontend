import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft, faBullhorn, faCalendarCheck, faChevronDown, faChevronRight, faCircleCheck, faCircleExclamation, faFolderOpen, faPenToSquare, faPlus, faTrashCan, faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import { loadSavedTimetable, replaceBlocks, unpublishTimetable, type SavedTimetable } from '../../../api/planner.js';
import { leftOutNotice } from '../plannedWhere.js';
import { notPlannedRefusal, notPlannedToast } from '../plannerStaff.js';
import { outsideSubjectTimeDialog } from '../subjectTimeRefusal.js';
import ConfirmDialog from '../../../components/common/ConfirmDialog.js';
import LoadingSpinner from '../../../components/common/LoadingSpinner.js';
import { useToast } from '../../../components/common/Toast.js';
import BranchPicker from '../../branches/BranchPicker.js';
import { usePermissions } from '../../../hooks/usePermissions.js';
import { useBranch } from '../../branches/useBranch.js';
import { PLANNER_WEEK, usePlannerData } from '../usePlannerData.js';
import { inSyncWith, markLoaded, readOpenTimetable, writeOpenTimetable, writeSynced } from '../openTimetable.js';
import { snapshotKey, snapshotOf } from '../undoHistory.js';
import { ago, blocksText, statusByText, weekHealth, type WeekHealth } from './plannerHome.js';
import { plannerBackPath } from './plannerBack.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { resolveLandingPath, storedTeacherId, type Device } from '../../../utils/landingPath.js';
import PublishDialog from '../PublishDialog.js';
import { MAX_DRAFTS, draftLimitProblem, publishesOn } from '../publishing.js';

// Planner home — the first thing the Planner shows (full screen, its own tab).
// Answers two questions at a glance: what's live (the published timetable)
// and what's in progress (the working copy in the editor and the drafts).
// Everything opens in the editor at /tools/operations-planner/edit.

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
  const { branches, branchId, branchName, pick, loaded: branchesLoaded } = useBranch();
  /** No branch set up yet — the Planner plans one branch at a time, so say so (and where to add one). */
  const noBranch = branchesLoaded && branches.length === 0;
  /** Only admins can save branches (Settings → Company); everyone else is told who can. */
  const { isAdmin } = usePermissions();
  const data = usePlannerData(branchId, msg => showToast(msg, 'error'));
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);
  // "Back" = the page they came from (e.g. the phone's Manager view), else the first page after login. Hidden when that's
  // the Planner itself.
  const { isMobile, btn } = useRowButton();
  // The start page depends on the width, as signing in does (BR-VIEW-19).
  const device: Device = isMobile ? 'phone' : 'computer';
  const { data: startPath } = useQuery({ queryKey: ['landing-path', storedTeacherId(), device], queryFn: () => resolveLandingPath(storedTeacherId(), device), staleTime: Infinity });
  const backPath = plannerBackPath(startPath);
  const showBack = !!backPath && !backPath.startsWith('/tools/operations-planner');
  useEffect(() => { document.title = `Planner${branchName ? ` · ${branchName}` : ''} — KinderTech`; }, [branchName]);

  const published = data.savedTimetables.find(t => t.status === 'published') ?? null;
  const scheduled = data.savedTimetables.filter(t => t.status === 'scheduled').sort((a, b) => (a.publishAt ?? '').localeCompare(b.publishAt ?? ''));
  const drafts = data.savedTimetables.filter(t => t.status === 'draft');
  const past = data.savedTimetables.filter(t => t.status === 'past');
  const limit = draftLimitProblem(drafts.length);
  const newHint = limit ?? (noBranch ? (isAdmin ? 'Add a branch first — Settings → Company → Branches' : 'Ask an admin to add a branch') : undefined);
  const [publishing, setPublishing] = useState<SavedTimetable | null>(null);
  const [showPast, setShowPast] = useState(false);
  const open = readOpenTimetable(branchId);
  const openSaved = data.savedTimetables.find(t => t.id === open?.id) ?? null;
  const health = useMemo(() => weekHealth(data.blocks, data.everyBlock, data.allTeachers, data.classrooms, data.subjects), [data.blocks, data.everyBlock, data.allTeachers, data.classrooms, data.subjects]);
  const refreshSaved = () => qc.invalidateQueries({ queryKey: ['saved-timetables', branchId] });

  /**
   * Opening or starting a timetable replaces the working copy. The working copy is on the server and shared,
   * so "a draft is open in this browser" proves nothing — only a working copy that is exactly what was last saved
   * into (or loaded from) the open timetable goes through without asking. Anything else asks first.
   */
  const workingKey = useMemo(() => snapshotKey(snapshotOf(data.blocks)), [data.blocks]);
  // The server says which saved timetable the working copy is exactly (it's shared, so only the server knows);
  // this browser's record of its last save / load is the fallback while that list refreshes.
  const matching = data.savedTimetables.find(t => t.matchesWorkingCopy) ?? null;
  const inSync = !!openSaved?.matchesWorkingCopy || inSyncWith(branchId, open?.id, workingKey);
  const replacing = (title: string, label: string, go: () => Promise<void>) => {
    // Nothing is lost when the working copy is exactly a saved timetable — the open one or any other.
    if (!data.blocks.length || inSync || matching) { void go(); return; }
    const n = `${data.blocks.length} block${data.blocks.length === 1 ? '' : 's'}`;
    setConfirm({
      title, label, onConfirm: go,
      message: openSaved
        ? `The working copy in the editor (${n}) has changes that aren’t saved to “${openSaved.name}” — they will be replaced.`
        : `The working copy in the editor (${n}) isn’t saved as a timetable — it will be replaced.`,
    });
  };
  const openTimetable = (t: SavedTimetable) => ((t.matchesWorkingCopy || (open?.id === t.id && inSync))
    // Already in the editor, exactly as saved — just go back to it, like "Continue editing".
    ? navigate(`${EDITOR}?t=${t.id}`)
    : replacing(`Open “${t.name}”?`, 'Open', async () => {
      setBusy(true);
      try {
        const loaded = await loadSavedTimetable(t.id, PLANNER_WEEK);
        // One heads-up: who on it isn't planned (their blocks are kept and marked), then any deleted tasks left out.
        const notice = [notPlannedToast(loaded.notPlanned), leftOutNotice(loaded.leftOut)].filter(Boolean).join(' ');
        if (notice) showToast(notice, 'info');
        markLoaded(branchId, t.id);
        writeOpenTimetable(branchId, { id: t.id, name: t.name });
        // The editor starts from the loaded week (and knows it's that timetable), not a cached one.
        await Promise.all([qc.invalidateQueries({ queryKey: ['planner-blocks'] }), qc.invalidateQueries({ queryKey: ['saved-timetables', branchId] }), qc.invalidateQueries({ queryKey: ['planner-staff'] })]);
        navigate(`${EDITOR}?t=${t.id}`);
      } catch (e) {
        // The server's reason when it gives one (e.g. "This timetable can’t be read — nothing was changed.").
        showToast(e instanceof Error && e.message ? e.message : 'Couldn’t open that timetable.', 'error');
      } finally { setBusy(false); }
    }));
  const startNew = () => replacing('Start a new timetable?', 'Start new', async () => {
    if (!branchId) return;
    setBusy(true);
    try { await replaceBlocks(PLANNER_WEEK, branchId, []); writeOpenTimetable(branchId, null); writeSynced(branchId, null); navigate(EDITOR); }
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
    onConfirm: () => { data.deleteSaved(t.id); if (open?.id === t.id) { writeOpenTimetable(branchId, null); writeSynced(branchId, null); } },
  });

  return (
    <div style={{ minHeight: '100vh', background: C.bg, fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif', color: C.text }}>
      <header style={{ position: 'sticky', top: 0, zIndex: 10, paddingTop: 'env(safe-area-inset-top)', background: C.card, borderBottom: `1px solid ${C.border}` }}>
        <div style={{ maxWidth: 1040, margin: '0 auto', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {showBack && <Link to={backPath!} title="Back" aria-label="Back" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: isMobile ? 44 : 32, height: isMobile ? 44 : 32, borderRadius: 8, border: `1px solid ${C.border}`, color: C.sub, textDecoration: 'none' }}>
            <FontAwesomeIcon icon={faArrowLeft} style={{ fontSize: 13 }} />
          </Link>}
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Planner</h1>
          <span style={{ flex: 1 }} />
          {limit && <span role="status" style={{ fontSize: 12, fontWeight: 600, color: C.amber }}>{limit}</span>}
          <button type="button" onClick={startNew} disabled={busy || !branchId || !!limit} title={newHint}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: isMobile ? 44 : 36, padding: '0 16px', borderRadius: 8, border: 'none', background: C.primary, color: '#fff', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: busy || limit || !branchId ? 'default' : 'pointer', opacity: busy || limit || !branchId ? 0.45 : 1 }}>
            <FontAwesomeIcon icon={faPlus} /> New timetable
          </button>
        </div>
      </header>

      <div style={{ maxWidth: 1040, margin: '0 auto', padding: '16px 16px 0', display: 'flex', justifyContent: 'flex-end' }}>
        <BranchPicker branches={branches} value={branchId} onChange={pick} />
      </div>

      {noBranch ? (
        <main style={{ maxWidth: 1040, margin: '0 auto', padding: '8px 16px 48px' }}>
          <div role="status" style={{ padding: 16, borderRadius: 12, background: C.card, border: `1px dashed ${C.border}` }}>
            <div style={{ fontSize: 14, fontWeight: 700 }}>No branch set up yet.</div>
            <div style={{ marginTop: 4, fontSize: 13, color: C.muted }}>The Planner plans one branch at a time — add yours first.</div>
            {isAdmin
              ? <Link to="/settings/company#branches" style={{ display: 'inline-block', marginTop: 12, fontSize: 13, fontWeight: 600, color: C.primary }}>Add a branch</Link>
              : <div style={{ marginTop: 12, fontSize: 13, color: C.muted }}>Ask an admin to add one (Settings → Company → Branches).</div>}
          </div>
        </main>
      ) : data.loading ? (
        <div style={{ padding: 48, display: 'flex', justifyContent: 'center' }}><LoadingSpinner /></div>
      ) : (
        <main style={{ maxWidth: 1040, margin: '0 auto', padding: '8px 16px 48px', display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ flex: '2 1 520px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 24 }}>
            <Section title="Published">
              {published
                ? <PublishedCard t={published} onOpen={() => openTimetable(published)} onUnpublish={() => unpublish(published)} />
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
                        <div style={{ marginTop: 2, fontSize: 12, color: C.muted }}>{[statusByText(t), published ? `“${published.name}” stays live until then` : 'Goes live by itself on that day', blocksText(t.blockCount)].filter(Boolean).join(' · ')}</div>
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
              {/* "From T1" only when the working copy really is T1 (it's shared — another browser may have loaded something else). */}
              <WorkingCopy health={health} notPlanned={data.notPlanned.summary?.count ?? 0} staffError={data.staffError} blocks={data.blocks.length} from={inSync ? openSaved : matching} onContinue={() => { const from = inSync ? openSaved : matching; navigate(from ? `${EDITOR}?t=${from.id}` : EDITOR); }} />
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
                        <div style={{ fontSize: 12, color: C.muted }}>{statusByText(t) ?? (t.publishedAt ? `Was published ${ago(t.publishedAt)}` : 'No longer live')} · {blocksText(t.blockCount)}</div>
                      </div>
                      <button type="button" onClick={() => openTimetable(t)} disabled={busy} style={btn()}><FontAwesomeIcon icon={faFolderOpen} /> Open</button>
                      <button type="button" onClick={() => remove(t)} disabled={busy} aria-label={`Delete ${t.name}`} title="Delete" style={{ ...btn(), width: isMobile ? 44 : 32, padding: 0, justifyContent: 'center', color: C.red }}><FontAwesomeIcon icon={faTrashCan} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      )}

      {publishing && (
        <PublishDialog name={publishing.name} branchName={branchName} current={published && published.id !== publishing.id ? published.name : null}
          onCancel={() => setPublishing(null)}
          onPublish={async at => {
            const target = publishing; setPublishing(null);
            const r = await data.publish(target.id, at);
            if (r === true) showToast(at ? publishesOn(at.toISOString()) : 'Published');
            else if (r && 'outsideTime' in r) {
              // Lessons outside their subject's allowed time (BR-PLAN-121 (3)) — offer the editor to move them.
              const d = outsideSubjectTimeDialog(r.outsideTime, { name: target.name, scheduling: !!at, inEditor: false, subjects: data.allSubjects });
              setConfirm({ title: d.title, message: d.message, label: 'Open in the editor', onConfirm: () => openTimetable(target) });
            } else if (r && 'notPlanned' in r) {
              // Blocks on someone who isn't planned — say who, and offer the editor to move them.
              const d = notPlannedRefusal(r.notPlanned, { name: target.name, scheduling: !!at, inEditor: false });
              setConfirm({ title: d.title, message: d.message, label: 'Open in the editor', onConfirm: () => openTimetable(target) });
            }
          }} />
      )}
      {confirm && (
        <ConfirmDialog title={confirm.title} message={confirm.message} confirmLabel={confirm.label} destructive={confirm.destructive}
          // Close first, then run — an action that asks again (Open → "the working copy will be replaced") opens its own dialog.
          onConfirm={() => { const go = confirm.onConfirm; setConfirm(null); void go(); }} onCancel={() => setConfirm(null)} />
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

/** Row buttons sized for this screen (44 px on a phone), and whether it's a phone. */
function useRowButton() {
  const { isMobile } = useIsMobile();
  return { isMobile, btn: (primary = false) => button(primary, isMobile) };
}

/** A row's button: 44 px tall on a phone (touch), 32 at desktop width. */
const button = (primary: boolean, isMobile: boolean): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: isMobile ? 44 : 32, padding: '0 12px', borderRadius: 8,
  border: primary ? 'none' : `1px solid ${C.border}`, background: primary ? C.primary : C.card, color: primary ? '#fff' : C.text,
  fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
});

function PublishedCard({ t, onOpen, onUnpublish }: { t: SavedTimetable; onOpen: () => void; onUnpublish: () => void }) {
  const { isMobile, btn } = useRowButton();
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
          {[statusByText(t) ?? (t.publishedAt ? `Published ${ago(t.publishedAt)}` : null), blocksText(t.blockCount)].filter(Boolean).join(' · ')}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={onOpen} style={btn(true)}><FontAwesomeIcon icon={faFolderOpen} /> Open</button>
        <button type="button" onClick={onUnpublish} style={btn()}>Unpublish</button>
      </div>
    </div>
  );
}

function WorkingCopy({ health, notPlanned, staffError, blocks, from, onContinue }: { health: WeekHealth; notPlanned: number; staffError: boolean; blocks: number; from: SavedTimetable | null; onContinue: () => void }) {
  const { isMobile, btn } = useRowButton();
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
        {notPlanned > 0 && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: C.red }}><FontAwesomeIcon icon={faTriangleExclamation} /> {notPlanned} block{notPlanned === 1 ? '' : 's'} on staff who aren’t planned</span>
        )}
        {/* Who's planned couldn't load: no all-clear — blocks on leavers can't be ruled out. */}
        {staffError && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: C.amber }}><FontAwesomeIcon icon={faCircleExclamation} /> Couldn’t check who’s planned</span>
        )}
        {problems.length === 0 && notPlanned === 0 && !staffError
          ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: C.green }}><FontAwesomeIcon icon={faCircleCheck} /> Every lesson is complete, nothing double-booked, every class has its lessons.</span>
          : problems.map(p => (
            <span key={p} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: C.amber }}><FontAwesomeIcon icon={faCircleExclamation} /> {p}</span>
          ))}
      </div>
    </div>
  );
}

function DraftRow({ t, first, isOpen, disabled, onOpen, onPublish, onDelete }: { t: SavedTimetable; first: boolean; isOpen: boolean; disabled: boolean; onOpen: () => void; onPublish: () => void; onDelete: () => void }) {
  const { isMobile, btn } = useRowButton();
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderTop: first ? 'none' : `1px solid ${C.border}`, flexWrap: 'wrap' }}>
      <div style={{ flex: 1, minWidth: 180 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>{t.name}</span>
          {isOpen && <span style={{ padding: '1px 6px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: C.primaryLight, color: C.primary }}>In the editor</span>}
        </div>
        <div style={{ marginTop: 2, fontSize: 12, color: C.muted }}>{[statusByText(t), blocksText(t.blockCount), `saved ${ago(t.updatedAt)}`].filter(Boolean).join(' · ')}</div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={onOpen} disabled={disabled} style={btn()}><FontAwesomeIcon icon={faFolderOpen} /> Open</button>
        <button type="button" onClick={onPublish} disabled={disabled} style={btn()}><FontAwesomeIcon icon={faBullhorn} /> Publish</button>
        <button type="button" onClick={onDelete} disabled={disabled} aria-label={`Delete ${t.name}`} title="Delete"
          style={{ ...btn(), width: isMobile ? 44 : 32, padding: 0, justifyContent: 'center', color: C.red }}><FontAwesomeIcon icon={faTrashCan} /></button>
      </div>
    </div>
  );
}
