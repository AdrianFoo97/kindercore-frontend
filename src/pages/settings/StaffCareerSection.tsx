import { Fragment, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faTrash, faPen, faStar, faArrowUp, faRoad, faCheck, faArrowsUpDown } from '@fortawesome/free-solid-svg-icons';
import { createCareerRecord, updateCareerRecord, deleteCareerRecord } from '../../api/career.js';
import { useToast } from '../../components/common/Toast.js';
import { useDeleteDialog } from '../../components/common/DeleteDialog.js';
import type { CareerRecord, Department, Position } from '../../types/index.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { confirmationProblem, durationLabel, soFarLabel } from './staffDates.js';
import type { ChangeDraft } from './StaffEditGroups.js';
import type { StaffDraft } from './staffRecordForm.js';

// The staff record's Career History section (EditTeacherPage, ?tab=career): the timeline of positions and levels, the
// Confirmed dot (BR-STAFF-24 to 27), and — with "See pay & salaries" — recording, correcting and deleting a step. A step
// also moves the record's current position and level in the Edit form (`change`).

const C = {
  primary: '#5a67d8', primaryLight: '#eef0fa', card: '#fff', text: '#1e293b',
  muted: '#94a3b8', sub: '#475569', border: '#e2e8f0', green: '#059669',
};

/**
 * The career forms as typed — a new step and a step being corrected. Held by the record page, not the section, so
 * switching to another section and back keeps a half-filled form (as Edit keeps its typing).
 */
export function useCareerDrafts() {
  const [showCareerForm, setShowCareerForm] = useState(false);
  const [careerPosId, setCareerPosId] = useState('');
  const [careerLevel, setCareerLevel] = useState(0);
  const [careerDate, setCareerDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [careerNotes, setCareerNotes] = useState('');
  const [careerSaving, setCareerSaving] = useState(false);
  const [editingCareerRecId, setEditingCareerRecId] = useState<string | null>(null);
  const [editCareerPosId, setEditCareerPosId] = useState('');
  const [editCareerLevel, setEditCareerLevel] = useState(0);
  const [editCareerDate, setEditCareerDate] = useState('');
  return {
    showCareerForm, setShowCareerForm, careerPosId, setCareerPosId, careerLevel, setCareerLevel, careerDate, setCareerDate,
    careerNotes, setCareerNotes, careerSaving, setCareerSaving, editingCareerRecId, setEditingCareerRecId,
    editCareerPosId, setEditCareerPosId, editCareerLevel, setEditCareerLevel, editCareerDate, setEditCareerDate,
  };
}

export type CareerDrafts = ReturnType<typeof useCareerDrafts>;

export default function StaffCareerSection({ id, isNew, seesPay, form, change, careerHistory, allPositions, departmentList, drafts }: {
  id: string | undefined; isNew: boolean; seesPay: boolean;
  form: StaffDraft; change: ChangeDraft;
  careerHistory: CareerRecord[]; allPositions: Position[]; departmentList: Department[];
  /** The page's `useCareerDrafts()`. */
  drafts: CareerDrafts;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { confirm: confirmDeleteRecord } = useDeleteDialog();
  const {
    showCareerForm, setShowCareerForm, careerPosId, setCareerPosId, careerLevel, setCareerLevel, careerDate, setCareerDate,
    careerNotes, setCareerNotes, careerSaving, setCareerSaving, editingCareerRecId, setEditingCareerRecId,
    editCareerPosId, setEditCareerPosId, editCareerLevel, setEditCareerLevel, editCareerDate, setEditCareerDate,
  } = drafts;

  // Positions grouped by department for the two career-history position
  // pickers below — a flat list would get unwieldy once a second
  // department exists alongside Academic.
  const positionOptionGroups = useMemo(() => {
    const byDept = new Map<string, typeof allPositions>();
    for (const p of allPositions) {
      const key = p.departmentId ?? '__none';
      if (!byDept.has(key)) byDept.set(key, []);
      byDept.get(key)!.push(p);
    }
    const groups = departmentList
      .filter(d => byDept.has(d.departmentId))
      .map(d => ({ label: d.name, items: byDept.get(d.departmentId)! }));
    if (byDept.has('__none')) groups.push({ label: 'Other', items: byDept.get('__none')! });
    return groups;
  }, [allPositions, departmentList]);

  const setPositionId = (v: string) => change('positionId', v);
  const setLevel = (v: number) => change('level', v);
  const { joinedAt, confirmedAt, resignedAt, positionId } = form;
  const isFixedSalary = form.salaryType === 'fixed';
  const todayMy = todayInMalaysia();
  const confirmProblem = confirmationProblem(confirmedAt || null, joinedAt || null, resignedAt || null, todayMy);

  const handleAddCareer = async () => {
    if (!careerPosId || !careerDate || !id) return;
    setCareerSaving(true);
    try {
      await createCareerRecord(id, { positionId: careerPosId, level: careerLevel, effectiveDate: careerDate, notes: careerNotes.trim() || null });
      qc.invalidateQueries({ queryKey: ['career-records', id] });
      qc.invalidateQueries({ queryKey: ['planner-teachers'] });
      qc.invalidateQueries({ queryKey: ['salary-teachers'] });
      // Update local state to reflect the new current position/level
      setPositionId(careerPosId);
      setLevel(careerLevel);
      showToast('Career record added');
      setShowCareerForm(false);
      setCareerPosId(''); setCareerLevel(0); setCareerNotes('');
    } catch (e: any) {
      showToast(e?.message ?? 'Failed to add', 'error');
    }
    setCareerSaving(false);
  };

  const startEditCareer = (rec: any) => {
    setEditingCareerRecId(rec.id);
    setEditCareerPosId(rec.positionId);
    setEditCareerLevel(rec.level);
    setEditCareerDate(rec.effectiveDate.slice(0, 10));
  };

  const handleSaveCareerEdit = async () => {
    if (!editingCareerRecId || !editCareerPosId || !editCareerDate) return;
    setCareerSaving(true);
    try {
      await updateCareerRecord(editingCareerRecId, { positionId: editCareerPosId, level: editCareerLevel, effectiveDate: editCareerDate });
      qc.invalidateQueries({ queryKey: ['career-records', id] });
      qc.invalidateQueries({ queryKey: ['planner-teachers'] });
      qc.invalidateQueries({ queryKey: ['salary-teachers'] });
      // Update local state if this was the latest record
      const updated = careerHistory.find((r: any) => r.id === editingCareerRecId);
      if (updated && careerHistory.indexOf(updated) === 0) {
        setPositionId(editCareerPosId);
        setLevel(editCareerLevel);
      }
      showToast('Career record updated');
      setEditingCareerRecId(null);
    } catch (e: any) {
      showToast(e?.message ?? 'Failed to update', 'error');
    }
    setCareerSaving(false);
  };

  const handleDeleteCareer = async (record: any) => {
    const ok = await confirmDeleteRecord({
      entityType: 'career record',
      entityName: `${record.positionId} Level ${record.level}`,
      title: 'Delete this career record?',
      consequence: <>This career entry will be removed. The teacher's current position will update to the next most recent record.</>,
      onConfirm: async () => {
        await deleteCareerRecord(record.id);
        qc.invalidateQueries({ queryKey: ['career-records', id] });
        qc.invalidateQueries({ queryKey: ['planner-teachers'] });
        qc.invalidateQueries({ queryKey: ['salary-teachers'] });
      },
    });
    if (ok) {
      // Update local state from next most recent record
      const remaining = careerHistory.filter((r: any) => r.id !== record.id);
      if (remaining.length > 0) {
        setPositionId(remaining[0].positionId);
        setLevel(remaining[0].level);
      } else {
        setPositionId('');
        setLevel(0);
      }
      showToast('Career record deleted');
    }
  };

  return (
    <>
      <style>{`@media (hover: hover) { .et-del-career:hover { color: #ef4444 !important; background: #fef2f2 !important; } }`}</style>
      {isFixedSalary ? (
        <div style={s.card}>
          <h2 style={{ ...s.sectionTitle, margin: 0, marginBottom: 8 }}>Career History</h2>
          <p style={{ fontSize: 13, color: C.muted, margin: 0 }}>Career progression is not tracked for fixed salary employees.</p>
        </div>
      ) : <div style={s.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 8, flexWrap: 'wrap' }}>
          <h2 style={{ ...s.sectionTitle, margin: 0 }}>Career History</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {!isNew && (
              <button onClick={() => navigate(`/teachers/${id}/career`)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 14px', fontSize: 12, fontWeight: 600, borderRadius: 7, border: `1px solid ${C.primary}`, background: '#fff', color: C.primary, cursor: 'pointer' }}>
                <FontAwesomeIcon icon={faRoad} style={{ fontSize: 10 }} /> View Progression
              </button>
            )}
            {!isNew && !showCareerForm && seesPay && (
              <button onClick={() => {
                setShowCareerForm(true);
                // First career record → use join date; otherwise use today
                setCareerDate(careerHistory.length === 0 && joinedAt ? joinedAt : new Date().toISOString().slice(0, 10));
                setCareerPosId(positionId || (allPositions[0]?.positionId ?? ''));
                setCareerLevel(0);
              }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 14px', fontSize: 12, fontWeight: 600, borderRadius: 7, border: 'none', background: C.primary, color: '#fff', cursor: 'pointer' }}>
                <FontAwesomeIcon icon={faPlus} style={{ fontSize: 10 }} /> Record Progression
              </button>
            )}
          </div>
        </div>

        {/* Timeline */}
        {isNew ? (
          <p style={{ fontSize: 12, color: C.muted, margin: 0 }}>Save the teacher first, then add career records.</p>
        ) : careerHistory.length === 0 && !showCareerForm ? (
          <div style={{ textAlign: 'center', padding: '24px 0' }}>
            <p style={{ fontSize: 13, color: C.muted, margin: '0 0 8px' }}>No career records yet</p>
            <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>{seesPay ? 'Click “Record Progression” to start tracking.' : 'HR records position changes here.'}</p>
          </div>
        ) : (
          <div>
            {/* Inline add form — appears as first timeline entry */}
            {showCareerForm && (
              <div style={{ display: 'flex', gap: 0 }}>
                <div style={{ width: 80, flexShrink: 0, textAlign: 'right', paddingRight: 14, paddingTop: 2 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: C.primary }}>New</div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 24, flexShrink: 0 }}>
                  <div style={{ width: 12, height: 12, borderRadius: '50%', background: C.primary, border: `2px solid ${C.primary}`, boxShadow: '0 0 0 3px rgba(90, 103, 216, 0.15)', flexShrink: 0, marginTop: 3 }} />
                  <div style={{ width: 2, flex: 1, background: '#f1f5f9', minHeight: 16 }} />
                </div>
                <div style={{ flex: 1, paddingLeft: 14, paddingBottom: 20 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                    <select style={{ ...s.input, width: 'auto', flex: 1, minWidth: 120, fontSize: 12, padding: '6px 8px' }} value={careerPosId} onChange={e => setCareerPosId(e.target.value)}>
                      {positionOptionGroups.map(g => (
                        <optgroup key={g.label} label={g.label}>
                          {g.items.map(p => <option key={p.positionId} value={p.positionId}>{p.name}</option>)}
                        </optgroup>
                      ))}
                    </select>
                    <select style={{ ...s.input, width: 80, fontSize: 12, padding: '6px 8px' }} value={careerLevel} onChange={e => setCareerLevel(Number(e.target.value))}>
                      {Array.from({ length: (allPositions.find(p => p.positionId === careerPosId)?.maxLevel ?? 5) + 1 }, (_, i) => (
                        <option key={i} value={i}>Lvl {i}</option>
                      ))}
                    </select>
                    <input style={{ ...s.input, width: 130, fontSize: 12, padding: '6px 8px' }} type="date" value={careerDate} onChange={e => setCareerDate(e.target.value)} />
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button onClick={handleAddCareer} disabled={careerSaving || !careerPosId || !careerDate}
                      style={{ padding: '5px 14px', fontSize: 12, fontWeight: 600, borderRadius: 6, border: 'none', background: C.primary, color: '#fff', cursor: 'pointer', opacity: careerSaving ? 0.5 : 1 }}>
                      {careerSaving ? 'Saving...' : 'Save'}
                    </button>
                    <button onClick={() => setShowCareerForm(false)}
                      style={{ padding: '5px 14px', fontSize: 12, fontWeight: 600, borderRadius: 6, border: `1px solid ${C.border}`, background: C.card, color: C.muted, cursor: 'pointer' }}>
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}
            {(() => {
              // Every dot, newest first: the career records, and the confirmation date's own "Confirmed" dot placed
              // by date — above a record on the same day (BR-STAFF-24). Between each two dots, the time from the
              // older to the newer (BR-STAFF-25, 26); the newest also says how long so far (BR-STAFF-27).
              const recDays: string[] = careerHistory.map((r: any) => String(r.effectiveDate).slice(0, 10));
              const confirmedDay = confirmedAt && !confirmProblem ? confirmedAt : null;
              const at = confirmedDay ? recDays.findIndex(d => d <= confirmedDay) : -1;
              const confirmedPos = confirmedDay ? (at === -1 ? recDays.length : at) : -1;
              const dotDays = confirmedDay ? [...recDays.slice(0, confirmedPos), confirmedDay, ...recDays.slice(confirmedPos)] : recDays;
              const posOf = (i: number) => (confirmedPos !== -1 && i >= confirmedPos ? i + 1 : i);
              const gap = (pos: number) => (pos < dotDays.length - 1 ? (
                <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: '#64748b' }}>
                  <FontAwesomeIcon icon={faArrowsUpDown} style={{ fontSize: 10 }} />{durationLabel(dotDays[pos + 1], dotDays[pos])}
                </div>
              ) : null);
              const soFar = soFarLabel(dotDays[0] ?? todayMy, todayMy, resignedAt || null);
              const confirmedRow = confirmedDay && (() => {
                const cd = new Date(confirmedDay);
                return (
                  <div style={{ display: 'flex', gap: 0 }}>
                    <div style={{ width: 80, flexShrink: 0, textAlign: 'right', paddingRight: 14, paddingTop: 2 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>{cd.toLocaleDateString('en-MY', { day: 'numeric', month: 'short' })}</div>
                      <div style={{ fontSize: 10, color: C.muted }}>{cd.getFullYear()}</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 24, flexShrink: 0 }}>
                      <div aria-hidden style={{ width: 14, height: 14, borderRadius: '50%', flexShrink: 0, marginTop: 2, background: '#047857', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <FontAwesomeIcon icon={faCheck} style={{ fontSize: 8, color: '#fff' }} />
                      </div>
                      {confirmedPos < dotDays.length - 1 && <div style={{ width: 2, flex: 1, background: '#f1f5f9', minHeight: 32 }} />}
                    </div>
                    <div style={{ flex: 1, paddingLeft: 14, paddingBottom: 28 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#047857' }}>Confirmed</span>
                        <span style={{ fontSize: 12, color: '#64748b' }}>End of probation</span>
                        {confirmedPos === 0 && <span style={{ fontSize: 11.5, color: '#64748b' }}>· {soFar}</span>}
                      </div>
                      {gap(confirmedPos)}
                    </div>
                  </div>
                );
              })();
              return <>{careerHistory.map((rec: any, idx: number) => {
              const recPos = allPositions.find(p => p.positionId === rec.positionId);
              const isCurrent = idx === 0 && !showCareerForm;
              const prevRec = careerHistory[idx + 1];
              const isTitlePromotion = prevRec && rec.positionId !== prevRec.positionId;
              const isLevelUp = prevRec && !isTitlePromotion && rec.level > prevRec.level;
              const d = new Date(rec.effectiveDate);
              const isEditingThis = editingCareerRecId === rec.id;
              return (
                <Fragment key={rec.id}>
                {idx === confirmedPos && confirmedRow}
                <div style={{ display: 'flex', gap: 0 }}>
                  {/* Date — left side */}
                  <div style={{ width: 80, flexShrink: 0, textAlign: 'right', paddingRight: 14, paddingTop: 2 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: isCurrent ? C.text : C.muted }}>{d.toLocaleDateString('en-MY', { day: 'numeric', month: 'short' })}</div>
                    <div style={{ fontSize: 10, color: C.muted }}>{d.getFullYear()}</div>
                  </div>
                  {/* Dot + line */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 24, flexShrink: 0 }}>
                    <div style={{
                      width: isCurrent ? 12 : isTitlePromotion ? 11 : 10,
                      height: isCurrent ? 12 : isTitlePromotion ? 11 : 10,
                      borderRadius: '50%', flexShrink: 0, marginTop: 3,
                      background: isCurrent ? C.primary : isTitlePromotion ? '#f59e0b' : '#fff',
                      border: isCurrent ? `2px solid ${C.primary}` : isTitlePromotion ? `2px solid #f59e0b` : `2px solid ${C.border}`,
                      boxShadow: isCurrent ? '0 0 0 3px rgba(90, 103, 216, 0.15)' : isTitlePromotion ? '0 0 0 3px rgba(245, 158, 11, 0.15)' : 'none',
                    }} />
                    {posOf(idx) < dotDays.length - 1 && <div style={{ width: 2, flex: 1, background: '#f1f5f9', minHeight: 32 }} />}
                  </div>
                  {/* Content — right side */}
                  <div style={{ flex: 1, paddingLeft: 14, paddingBottom: 28 }}>
                    {isEditingThis ? (
                      <>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                          <select style={{ ...s.input, width: 'auto', flex: 1, minWidth: 120, fontSize: 12, padding: '6px 8px' }} value={editCareerPosId} onChange={e => setEditCareerPosId(e.target.value)}>
                            {positionOptionGroups.map(g => (
                              <optgroup key={g.label} label={g.label}>
                                {g.items.map(p => <option key={p.positionId} value={p.positionId}>{p.name}</option>)}
                              </optgroup>
                            ))}
                          </select>
                          <select style={{ ...s.input, width: 80, fontSize: 12, padding: '6px 8px' }} value={editCareerLevel} onChange={e => setEditCareerLevel(Number(e.target.value))}>
                            {Array.from({ length: (allPositions.find(p => p.positionId === editCareerPosId)?.maxLevel ?? 5) + 1 }, (_, i) => (
                              <option key={i} value={i}>Lvl {i}</option>
                            ))}
                          </select>
                          <input style={{ ...s.input, width: 130, fontSize: 12, padding: '6px 8px' }} type="date" value={editCareerDate} onChange={e => setEditCareerDate(e.target.value)} />
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button onClick={handleSaveCareerEdit} disabled={careerSaving}
                            style={{ padding: '5px 14px', fontSize: 12, fontWeight: 600, borderRadius: 6, border: 'none', background: C.primary, color: '#fff', cursor: 'pointer', opacity: careerSaving ? 0.5 : 1 }}>
                            {careerSaving ? 'Saving...' : 'Save'}
                          </button>
                          <button onClick={() => setEditingCareerRecId(null)}
                            style={{ padding: '5px 14px', fontSize: 12, fontWeight: 600, borderRadius: 6, border: `1px solid ${C.border}`, background: C.card, color: C.muted, cursor: 'pointer' }}>
                            Cancel
                          </button>
                        </div>
                      </>
                    ) : (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 13, fontWeight: 600, color: isCurrent ? C.text : C.sub }}>
                            {recPos?.name ?? rec.positionId}{rec.level > 0 ? ` — Level ${rec.level}` : ''}
                          </span>
                          {isTitlePromotion && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 700, color: '#92400e', background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)', padding: '3px 9px', borderRadius: 10, textTransform: 'uppercase', letterSpacing: '0.04em', border: '1px solid #fcd34d', boxShadow: '0 1px 3px rgba(251, 191, 36, 0.2)' }}>
                              <FontAwesomeIcon icon={faStar} style={{ fontSize: 8 }} /> Promoted
                            </span>
                          )}
                          {isLevelUp && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 700, color: C.green, background: '#dcfce7', padding: '2px 7px', borderRadius: 4, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                              <FontAwesomeIcon icon={faArrowUp} style={{ fontSize: 7 }} /> Level Up
                            </span>
                          )}
                          {isCurrent && <span style={{ fontSize: 10, fontWeight: 700, color: C.primary, background: C.primaryLight, padding: '2px 7px', borderRadius: 4, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Current</span>}
                          {posOf(idx) === 0 && <span style={{ fontSize: 11.5, color: '#64748b' }}>· {soFar}</span>}
                        </div>
                        {seesPay && <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <button onClick={() => startEditCareer(rec)} className="et-del-career" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', padding: '4px 6px', fontSize: 11, borderRadius: 4 }} title="Edit">
                            <FontAwesomeIcon icon={faPen} />
                          </button>
                          <button onClick={() => handleDeleteCareer(rec)} className="et-del-career" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', padding: '4px 6px', fontSize: 11, borderRadius: 4 }} title="Delete">
                            <FontAwesomeIcon icon={faTrash} />
                          </button>
                        </div>}
                      </div>
                    )}
                    {!isEditingThis && gap(posOf(idx))}
                  </div>
                </div>
                </Fragment>
              );
            })}{confirmedPos === careerHistory.length && confirmedRow}</>;
            })()}
          </div>
        )}
      </div>}
    </>
  );
}

const s: Record<string, React.CSSProperties> = {
  card: {
    background: C.card, borderRadius: 14, padding: '22px 26px', border: '1px solid #eef0f4', marginBottom: 16,
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.06)',
  },
  sectionTitle: { fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase' as const, letterSpacing: '0.06em', margin: '0 0 14px' },
  input: { width: '100%', padding: '9px 12px', fontSize: 13, border: `1px solid ${C.border}`, borderRadius: 8, outline: 'none', boxSizing: 'border-box' as const, fontFamily: 'inherit' },
};
