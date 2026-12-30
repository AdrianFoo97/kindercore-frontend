import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchTeachers } from '../../api/planner.js';
import { TEACHER_CONTENT_TOP } from '../../components/common/TeacherTopBar.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useOthersStaffApp } from '../../hooks/useOthersStaffApp.js';
import { ViewOnlyBand } from '../rewards/rewardsUi.js';

// Someone else's staff app (View Staff App, or another person's /teachers/:id page) shows the person's own data as they
// see it, but nothing in it acts as the viewer: no "+", no forms, no Withdraw (user, 2026-12-28).

/** A staff member's name from the staff list (the cache My Profile and Home share); null until it loads. */
export function useStaffName(teacherId: string | undefined, enabled = true): string | null {
  const { data } = useQuery({ queryKey: ['planner-teachers'], queryFn: fetchTeachers, enabled: enabled && !!teacherId });
  return data?.find(t => t.id === teacherId)?.name ?? null;
}

/** Above the person's list: "Viewing Wani’s incident reports. Only Wani can report an incident." */
export function OthersAppBand({ what, action }: { what: string; action: string }) {
  const { id } = useParams<{ id: string }>();
  const name = useStaffName(id);
  return <ViewOnlyBand name={name} preview={false} text={`Viewing ${name ? `${name}’s` : 'their'} ${what}. Only ${name ?? 'they'} can ${action}.`} />;
}

/**
 * A form that files something as the signed-in person (report an incident, request an item): the form in the person's
 * own app; in anyone else's, the page's title and a note instead — a wrapper, so the form's own queries never run there.
 */
export function OwnAppOnly({ title, action, children }: { title: string; action: string; children: ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const { isMobile } = useIsMobile();
  const others = useOthersStaffApp(id);
  const name = useStaffName(id, others);
  if (!others) return <>{children}</>;
  return (
    <div style={{
      paddingTop: isMobile ? TEACHER_CONTENT_TOP : 28, paddingRight: isMobile ? 16 : 32, paddingBottom: 40,
      paddingLeft: isMobile ? 16 : 32, minHeight: '100vh', background: '#f8fafc',
      fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', color: '#475569',
    }}>
      <div style={{ maxWidth: isMobile ? 640 : 560, margin: '0 auto' }}>
        <h1 style={{ margin: '0 0 16px', paddingLeft: 4, fontSize: isMobile ? 30 : 24, fontWeight: 800, color: '#334155', letterSpacing: '-0.02em' }}>
          {title}
        </h1>
        {/* No note in the View Staff App window: the floating "View only" pill says it. */}
        <ViewOnlyBand name={name} preview={false} text={`Only ${name ?? 'they'} can ${action}.`} />
      </div>
    </div>
  );
}
