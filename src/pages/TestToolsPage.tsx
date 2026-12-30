import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { apiFetch } from '../api/client.js';
import { fetchTestRunner } from '../api/admin.js';

type Tool = 'reset-leads' | 'reset-students' | 'reset-candidates' | 'seed-dummy' | 'seed-candidates' | 'seed-points';

interface ToolConfig {
  title: string; description: string; confirmLabel: string;
  /** Shown while it runs (default "Deleting…"). */
  busyLabel?: string;
  /** 'safe': it can be run again and loses nothing real — a calm confirm in green, and "Run again" afterwards. */
  tone?: 'safe';
  /** The confirm's question (default: the delete tools' warning). */
  confirmText?: string;
  /** The button that runs it again after it's done (safe tools only). */
  againLabel?: string;
  action: () => Promise<{ message: string; note: string }>;
}

export default function TestToolsPage({ tool }: { tool: Tool }) {
  const [status, setStatus] = useState<'idle' | 'confirming' | 'loading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  // These tools only exist on the test server — the backend answers 404
  // elsewhere, so production shows a notice instead of a button.
  const { data: testRunner, isLoading: checkingServer } = useQuery({ queryKey: ['test-runner'], queryFn: fetchTestRunner, retry: false });
  const queryClient = useQueryClient();

  const config = ({
    'reset-leads': {
      title: 'Reset All Leads',
      description: 'Permanently deletes every lead in the database. This cannot be undone.',
      confirmLabel: 'Yes, delete all leads',
      action: async () => { await apiFetch('/api/leads/reset', { method: 'DELETE' }); return { message: 'All leads have been deleted.', note: '' }; },
    },
    'reset-students': {
      title: 'Reset All Students',
      description: 'Permanently deletes every student record in the database. This cannot be undone.',
      confirmLabel: 'Yes, delete all students',
      action: async () => { await apiFetch('/api/students/reset', { method: 'DELETE' }); return { message: 'All students have been deleted.', note: '' }; },
    },
    'reset-candidates': {
      title: 'Reset All Candidates',
      description: 'Permanently deletes every candidate row in the database plus their resume files on disk. Meant for import iteration on a fresh env; not for regular use. This cannot be undone.',
      confirmLabel: 'Yes, delete all candidates',
      action: async () => {
        const res = await apiFetch<{ deleted: number; filesRemoved: number }>('/api/candidates/reset-all', { method: 'POST' });
        return { message: `Deleted ${res.deleted} candidate${res.deleted === 1 ? '' : 's'} and removed ${res.filesRemoved} resume file${res.filesRemoved === 1 ? '' : 's'}.`, note: '' };
      },
    },
    'seed-dummy': {
      title: 'Seed Dummy Leads',
      description: 'Inserts dummy leads covering all statuses (NEW, Contacted, Appt Booked, Follow-Up, Enrolled, Lost) with realistic data. Enrolled leads also create linked student records.',
      confirmLabel: 'Yes, seed dummy leads',
      action: async () => {
        const res = await apiFetch<{ message: string; students?: number; skippedStudents?: number; note?: string }>('/api/leads/seed-dummy', { method: 'POST' });
        return { message: res.message, note: res.note ?? '' };
      },
    },
    'seed-candidates': {
      title: 'Seed Dummy Candidates',
      description: 'Inserts ~25 realistic Malaysian kindergarten teacher candidates covering every pipeline status, mixed positions, qualifications and experience levels — plus a few that trigger the red/yellow flags so you can see them in action.',
      confirmLabel: 'Yes, seed dummy candidates',
      action: async () => {
        const res = await apiFetch<{ message: string; inserted: number }>('/api/candidates/seed-dummy', { method: 'POST' });
        return { message: res.message, note: '' };
      },
    },
    'seed-points': {
      title: 'Seed dummy happiness points',
      description: 'Gives everyone who hasn’t left happiness points for last month and this month, a few deductions and up to 4 reward redemptions. Earlier dummy happiness points are replaced; real happiness points stay as they are.',
      confirmLabel: 'Yes, seed dummy happiness points',
      busyLabel: 'Seeding…',
      tone: 'safe',
      confirmText: 'Replace the dummy happiness points? Real happiness points stay as they are.',
      againLabel: 'Seed again',
      action: async () => {
        const res = await apiFetch<{ message: string; people: number; grants: number; deductions: number; redemptions: number; note?: string }>('/api/points/seed-dummy', { method: 'POST' });
        // The Leaderboard, Rewards and HR points screens show the new points straight away.
        await queryClient.invalidateQueries({ predicate: q => String(q.queryKey[0]).startsWith('points-') });
        return { message: res.message, note: res.note ?? '' };
      },
    },
  } satisfies Record<Tool, ToolConfig>)[tool] as ToolConfig;
  const safe = config.tone === 'safe';

  async function handleConfirm() {
    setStatus('loading');
    try {
      const result = await config.action();
      setStatus('done');
      setMessage(result.message);
      setNote(result.note);
    } catch (e: unknown) {
      setStatus('error');
      setMessage(e instanceof Error ? e.message : 'Something went wrong.');
    }
  }

  return (
    <div style={{ maxWidth: 480, margin: '60px auto', padding: '0 24px' }}>
      <h2 style={{ fontSize: 20, fontWeight: 700, color: '#1a202c', marginBottom: 8 }}>{config.title}</h2>
      <p style={{ fontSize: 14, color: '#718096', marginBottom: 32 }}>{config.description}</p>

      {!checkingServer && !testRunner && (
        <p style={{ fontSize: 14, color: '#4a5568', background: '#f7fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 16 }}>
          This tool is only available on the test server, so live data can't be wiped by mistake.
        </p>
      )}

      {testRunner && status === 'idle' && (
        <button
          onClick={() => setStatus('confirming')}
          style={{ padding: '10px 20px', background: safe || tool === 'seed-dummy' || tool === 'seed-candidates' ? '#38a169' : '#e53e3e', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 600, fontSize: 14, cursor: 'pointer' }}
        >
          {config.title}
        </button>
      )}

      {status === 'confirming' && (
        <div style={{ background: safe ? '#f8fafc' : '#fff5f5', border: `1px solid ${safe ? '#e2e8f0' : '#feb2b2'}`, borderRadius: 10, padding: 20 }}>
          <p style={{ fontWeight: 600, color: safe ? '#334155' : '#c53030', marginBottom: 16, fontSize: 14 }}>
            {config.confirmText ?? 'Are you sure? This action is irreversible.'}
          </p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={handleConfirm}
              style={{ padding: '8px 18px', background: safe ? '#38a169' : '#e53e3e', color: '#fff', border: 'none', borderRadius: 7, fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
            >
              {config.confirmLabel}
            </button>
            <button
              onClick={() => setStatus('idle')}
              style={{ padding: '8px 18px', background: '#edf2f7', color: '#4a5568', border: 'none', borderRadius: 7, fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {status === 'loading' && (
        <p style={{ color: '#718096', fontSize: 14 }}>{config.busyLabel ?? 'Deleting…'}</p>
      )}

      {status === 'done' && (
        <>
          <div style={{ background: '#f0fff4', border: '1px solid #9ae6b4', borderRadius: 10, padding: 16 }}>
            <p style={{ color: '#276749', fontWeight: 600, fontSize: 14, margin: 0 }}>{message}</p>
            {note && (
              <p style={{ margin: '8px 0 0', fontSize: 13, fontWeight: 400, color: '#475569' }}>
                <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginRight: 6, color: '#b45309' }} />{note}
              </p>
            )}
          </div>
          {safe && config.againLabel && (
            <button
              onClick={() => setStatus('confirming')}
              style={{ marginTop: 16, padding: '8px 18px', background: '#edf2f7', color: '#4a5568', border: 'none', borderRadius: 7, fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
            >
              {config.againLabel}
            </button>
          )}
        </>
      )}

      {status === 'error' && (
        <div style={{ background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: 10, padding: 16 }}>
          <p style={{ color: '#c53030', fontSize: 14, margin: 0 }}>{message}</p>
        </div>
      )}
    </div>
  );
}
