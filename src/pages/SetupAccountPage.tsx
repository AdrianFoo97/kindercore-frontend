import { safeTopPage } from '../components/common/safeArea.js';
import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCircleCheck, faCircleExclamation, faCircleXmark, faEye, faEyeSlash, faLock, faSpinner,
} from '@fortawesome/free-solid-svg-icons';
import { apiFetch, rememberUser } from '../api/client.js';

// ─────────────────────────────────────────────────────────────────────────────
// Password requirements
// ─────────────────────────────────────────────────────────────────────────────

const PW_RULES = [
  { key: 'length', label: 'At least 8 characters', test: (v: string) => v.length >= 8 },
  { key: 'upper', label: 'One uppercase letter', test: (v: string) => /[A-Z]/.test(v) },
  { key: 'lower', label: 'One lowercase letter', test: (v: string) => /[a-z]/.test(v) },
  { key: 'number', label: 'One number', test: (v: string) => /\d/.test(v) },
] as const;

// The server's limits (auth.validator.ts): the name counts JS characters
// after trimming; the password counts UTF-8 bytes, so emoji cost more.
const NAME_MAX = 191;
const PASSWORD_MAX_BYTES = 72;
const utf8Bytes = (v: string) => new TextEncoder().encode(v).length;
const nameTooLong = (v: string) => v.trim().length > NAME_MAX;
const passwordTooLong = (v: string) => utf8Bytes(v) > PASSWORD_MAX_BYTES;

// ─────────────────────────────────────────────────────────────────────────────
// Icons
// ─────────────────────────────────────────────────────────────────────────────

const EyeIcon = () => <FontAwesomeIcon icon={faEye} style={{ fontSize: 18 }} />;

const EyeOffIcon = () => <FontAwesomeIcon icon={faEyeSlash} style={{ fontSize: 18 }} />;

const LockIcon = () => <FontAwesomeIcon icon={faLock} style={{ fontSize: 12 }} />;

const AlertIcon = ({ size = 15 }: { size?: number }) => (
  <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: size, flexShrink: 0, marginTop: 1 }} />
);

const CheckIcon = ({ color = 'currentColor', size = 13 }: { color?: string; size?: number }) => (
  <FontAwesomeIcon icon={faCircleCheck} style={{ fontSize: size, color }} />
);

const Spinner = ({ color = 'white' }: { color?: string }) => (
  <FontAwesomeIcon icon={faSpinner} spin style={{ fontSize: 16, flexShrink: 0, color: color === 'white' ? 'white' : '#374151' }} />
);

// ─────────────────────────────────────────────────────────────────────────────
// Field component (matches login page)
// ─────────────────────────────────────────────────────────────────────────────

function Field({ id, label, type, value, onChange, onBlur, error, placeholder, autoComplete, disabled, readOnly, suffix }: {
  id: string; label: string; type: string; value: string;
  onChange: (v: string) => void; onBlur: () => void; error: string;
  placeholder?: string; autoComplete?: string; disabled?: boolean; readOnly?: boolean;
  suffix?: React.ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  const hasError = !!error;
  const borderColor = hasError ? '#dc2626' : focused ? '#1d4ed8' : '#d1d5db';
  const boxShadow = hasError && focused ? '0 0 0 3px rgba(220,38,38,0.12)' : focused ? '0 0 0 3px rgba(29,78,216,0.12)' : 'none';

  return (
    <div style={{ marginBottom: 20 }}>
      <label htmlFor={id} style={S.label}>{label}</label>
      <div style={{ position: 'relative' }}>
        <input
          id={id} type={type} value={value}
          onChange={e => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => { setFocused(false); onBlur(); }}
          placeholder={placeholder} autoComplete={autoComplete}
          disabled={disabled} readOnly={readOnly}
          aria-invalid={hasError}
          aria-describedby={hasError ? `${id}-err` : undefined}
          style={{
            ...S.input, borderColor, boxShadow,
            paddingRight: suffix ? 46 : 14,
            background: readOnly ? '#f9fafb' : disabled ? '#f9fafb' : '#fff',
            color: readOnly ? '#6b7280' : disabled ? '#9ca3af' : '#0f172a',
            cursor: readOnly ? 'default' : undefined,
          }}
        />
        {suffix && <div style={S.inputSuffix}>{suffix}</div>}
      </div>
      {hasError && <p id={`${id}-err`} role="alert" style={S.fieldError}>{error}</p>}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Password strength indicator
// ─────────────────────────────────────────────────────────────────────────────

function PasswordRequirements({ password, visible }: { password: string; visible: boolean }) {
  const tooLong = passwordTooLong(password);
  if (!visible) return null;
  return (
    <div style={{ marginTop: -12, marginBottom: 16, padding: '10px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #f1f5f9' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 16px' }}>
        {PW_RULES.map(rule => {
          const pass = rule.test(password);
          return (
            <div key={rule.key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: pass ? '#16a34a' : '#64748b', fontWeight: 500, transition: 'color 0.2s' }}>
              <CheckIcon color={pass ? '#16a34a' : '#cbd5e1'} />
              <span>{rule.label}</span>
            </div>
          );
        })}
        {tooLong && (
          <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#b91c1c', fontWeight: 500 }}>
            <FontAwesomeIcon icon={faCircleXmark} style={{ fontSize: 12 }} />
            <span>Too long</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main page
// ─────────────────────────────────────────────────────────────────────────────

type PageState = 'loading' | 'ready' | 'expired' | 'used' | 'invalid' | 'success';

export default function SetupAccountPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('token') ?? '';

  // Page state
  const [pageState, setPageState] = useState<PageState>('loading');
  const [inviteEmail, setInviteEmail] = useState('');

  // Form state
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);

  // Touched state
  const [touched, setTouched] = useState({ name: false, password: false, confirm: false });

  // Submission
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Verify invite token on mount
  useEffect(() => {
    if (!inviteToken) { setPageState('invalid'); return; }
    apiFetch<{ email: string; role: string }>(`/api/auth/invite/${inviteToken}`)
      .then(data => { setInviteEmail(data.email); setPageState('ready'); })
      .catch((err: any) => {
        if (err?.status === 410) {
          setPageState(err.message?.includes('expired') ? 'expired' : 'used');
        } else {
          setPageState('invalid');
        }
      });
  }, [inviteToken]);

  // Validation
  const nameError = nameTooLong(name) ? `Your name is too long — use ${NAME_MAX} characters or fewer.`
    : touched.name && !name.trim() ? 'Please enter your full name.' : '';
  const allPwRulesPass = PW_RULES.every(r => r.test(password));
  const passwordError = passwordTooLong(password) ? 'Password is too long — please use a shorter one.'
    : touched.password && !allPwRulesPass ? 'Password does not meet requirements.' : '';
  const confirmError = touched.confirm && password !== confirmPassword ? 'Passwords do not match.' : '';
  const isFormValid = !!name.trim() && !nameTooLong(name) && allPwRulesPass && !passwordTooLong(password)
    && password === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, password: true, confirm: true });
    if (!isFormValid) return;

    setSubmitError('');
    setIsSubmitting(true);
    try {
      const data = await apiFetch<{ user: { id: string; email: string; name: string; role: string } }>('/api/auth/activate', {
        method: 'POST',
        body: JSON.stringify({ token: inviteToken, name: name.trim(), password }),
      });
      // Signed in by an httpOnly cookie; keep only who it is.
      rememberUser(data.user);
      setPageState('success');
      setTimeout(() => navigate('/leads'), 2000);
    } catch (err: any) {
      setSubmitError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Render states ─────────────────────────────────────────────────────────

  const renderContent = () => {
    if (pageState === 'loading') {
      return (
        <div style={{ textAlign: 'center', padding: '40px 0' }}>
          <Spinner color="gray" />
          <p style={{ marginTop: 16, fontSize: 14, color: '#64748b' }}>Verifying your invite...</p>
        </div>
      );
    }

    if (pageState === 'invalid' || pageState === 'expired' || pageState === 'used') {
      const messages = {
        invalid: { title: 'Invalid invite link', desc: 'This link is not valid. Please ask your administrator for a new invite.' },
        expired: { title: 'Invite expired', desc: 'This invite link has expired. Please ask your administrator to send a new one.' },
        used: { title: 'Already activated', desc: 'This invite has already been used. You can sign in with your credentials.' },
      };
      const m = messages[pageState];
      return (
        <div style={{ textAlign: 'center' }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: pageState === 'used' ? '#dbeafe' : '#fef2f2', color: pageState === 'used' ? '#1d4ed8' : '#b91c1c', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
            {pageState === 'used' ? <CheckIcon color="#1d4ed8" size={24} /> : <AlertIcon size={24} />}
          </div>
          <h2 style={S.formTitle}>{m.title}</h2>
          <p style={{ ...S.formSubtitle, marginBottom: 28 }}>{m.desc}</p>
          <Link to="/login" style={{ color: '#1d4ed8', fontSize: 14, fontWeight: 600, textDecoration: 'none' }}>
            Go to sign in
          </Link>
        </div>
      );
    }

    if (pageState === 'success') {
      return (
        <div style={{ textAlign: 'center' }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', transition: 'transform 0.3s ease', transform: 'scale(1)' }}>
            <CheckIcon color="#16a34a" size={24} />
          </div>
          <h2 style={S.formTitle}>Account created</h2>
          <p style={{ ...S.formSubtitle, marginBottom: 8 }}>Your account is ready. Redirecting to the dashboard...</p>
          <div style={{ marginTop: 16 }}><Spinner color="gray" /></div>
        </div>
      );
    }

    // ── Ready state: show form ─────────────────────────────────────────────
    return (
      <>
        <div style={S.formHeader}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, marginBottom: 24 }}>
            <svg width="30" height="30" viewBox="0 0 30 30" fill="none">
              <rect width="30" height="30" rx="8" fill="#1d4ed8" />
              <text x="15" y="21" textAnchor="middle" fill="white" fontSize="17" fontWeight="800">K</text>
            </svg>
            <span style={{ fontSize: 19, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.3px' }}>KinderTech</span>
          </div>
          <h2 style={S.formTitle}>Set up your account</h2>
          <p style={S.formSubtitle}>You've been invited to access the admin portal. Complete your account setup below.</p>
        </div>

        {submitError && (
          <div role="alert" style={S.authErrorBanner}>
            <AlertIcon />
            <span>{submitError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <Field
            id="setup-name" label="Full name" type="text" value={name}
            onChange={v => { setName(v); if (submitError) setSubmitError(''); }}
            onBlur={() => setTouched(t => ({ ...t, name: true }))}
            error={nameError} placeholder="Your full name" autoComplete="name" disabled={isSubmitting}
          />

          <Field
            id="setup-email" label="Work email" type="email" value={inviteEmail}
            onChange={() => {}} onBlur={() => {}} error="" readOnly
            autoComplete="email"
          />

          <div onFocus={() => setPasswordFocused(true)} onBlur={() => setPasswordFocused(false)}>
          <Field
            id="setup-password" label="Password" type={showPassword ? 'text' : 'password'} value={password}
            onChange={v => { setPassword(v); if (submitError) setSubmitError(''); }}
            onBlur={() => { setTouched(t => ({ ...t, password: true })); }}
            error={passwordError} placeholder="Create a password" autoComplete="new-password" disabled={isSubmitting}
            suffix={
              <button type="button" onClick={() => setShowPassword(s => !s)} style={S.eyeBtn} aria-label={showPassword ? 'Hide password' : 'Show password'} title={showPassword ? 'Hide password' : 'Show password'}>
                {showPassword ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            }
          />

          </div>
          <PasswordRequirements password={password} visible={passwordFocused || (touched.password && !allPwRulesPass) || passwordTooLong(password)} />

          <Field
            id="setup-confirm" label="Confirm password" type={showConfirm ? 'text' : 'password'} value={confirmPassword}
            onChange={v => { setConfirmPassword(v); if (submitError) setSubmitError(''); }}
            onBlur={() => setTouched(t => ({ ...t, confirm: true }))}
            error={confirmError} placeholder="Confirm your password" autoComplete="new-password" disabled={isSubmitting}
            suffix={
              <button type="button" onClick={() => setShowConfirm(s => !s)} style={S.eyeBtn} aria-label={showConfirm ? 'Hide password' : 'Show password'} title={showConfirm ? 'Hide password' : 'Show password'}>
                {showConfirm ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            }
          />

          <button
            type="submit"
            disabled={isSubmitting || !isFormValid}
            className="kc-submit-btn"
            style={{
              ...S.submitBtn,
              opacity: isSubmitting ? 0.72 : !isFormValid ? 0.55 : 1,
              cursor: isSubmitting || !isFormValid ? 'default' : 'pointer',
            }}
          >
            {isSubmitting
              ? <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9 }}><Spinner />Creating account...</span>
              : 'Create account'}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: 20 }}>
          <span style={{ fontSize: 13.5, color: '#64748b' }}>Already have an account? </span>
          <Link to="/login" style={{ fontSize: 13.5, color: '#1d4ed8', fontWeight: 600, textDecoration: 'none' }}>Sign in</Link>
        </div>

        <div style={S.secureNote}>
          <LockIcon />
          <span>Secured connection · Internal staff access only</span>
        </div>
      </>
    );
  };

  return (
    <>
      <style>{globalStyles}</style>
      <div style={S.page}>
        <div className="kc-setup-panel" style={S.formPanel}>
          <div className="kc-setup-card" style={S.formCard}>
            {renderContent()}
          </div>
        </div>
      </div>
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Styles (matching login page exactly)
// ─────────────────────────────────────────────────────────────────────────────

const globalStyles = `
  .kc-submit-btn:not(:disabled):hover {
    opacity: 0.92 !important;
  }
  .kc-submit-btn:not(:disabled):active {
    transform: translateY(0);
    opacity: 0.88 !important;
  }
  @media (max-width: 768px) {
    /* Matches LoginPage.tsx's own mobile fix — this page is reached
       from an invite link a teacher opens straight on their phone, so
       it needs the same iOS Safari auto-zoom-on-focus prevention
       (anything under 16px triggers it) and bigger touch targets. This
       page had neither: it was built without any isMobile handling at
       all while LoginPage.tsx already had it. */
    input[id^="setup-"] {
      padding: 15px 16px !important;
      border-radius: 12px !important;
      font-size: 16px !important;
    }
    /* Keep the typed dots clear of the show-password button. */
    #setup-password, #setup-confirm {
      padding-right: 46px !important;
    }
    .kc-submit-btn {
      padding: 16px !important;
      border-radius: 12px !important;
      font-size: 16px !important;
    }
    .kc-setup-card {
      border-radius: 0 !important;
      border: none !important;
      box-shadow: none !important;
      padding: 24px !important;
    }
    .kc-setup-panel {
      padding: 0 !important;
      background: #ffffff !important;
    }
  }
`;

const S: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    ...safeTopPage(),
    display: 'flex',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    WebkitFontSmoothing: 'antialiased',
  },
  formPanel: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: '#f8fafc',
    padding: '40px 24px',
  },
  formCard: {
    background: '#ffffff',
    borderRadius: 18,
    padding: '44px 40px',
    width: '100%',
    maxWidth: 440,
    boxShadow: '0 1px 2px rgba(0,0,0,0.04), 0 8px 40px rgba(0,0,0,0.07)',
    border: '1px solid #f1f5f9',
  },
  formHeader: {
    marginBottom: 28,
  },
  formTitle: {
    fontSize: 23,
    fontWeight: 800,
    color: '#0f172a',
    letterSpacing: '-0.4px',
    marginBottom: 6,
  },
  formSubtitle: {
    fontSize: 14,
    color: '#64748b',
    lineHeight: 1.55,
  },
  authErrorBanner: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: 10,
    padding: '13px 16px',
    background: '#fef2f2',
    border: '1px solid #fecaca',
    borderRadius: 10,
    color: '#b91c1c',
    fontSize: 13.5,
    fontWeight: 500,
    lineHeight: 1.5,
    marginBottom: 24,
  },
  label: {
    display: 'block',
    fontSize: 13.5,
    fontWeight: 600,
    color: '#374151',
    marginBottom: 6,
    letterSpacing: '0.008em',
  },
  input: {
    width: '100%',
    padding: '11px 14px',
    borderRadius: 9,
    border: '1.5px solid',
    fontSize: 15,
    outline: 'none',
    boxSizing: 'border-box' as const,
    transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
    lineHeight: 1.5,
    fontFamily: 'inherit',
  },
  inputSuffix: {
    position: 'absolute' as const,
    right: 0,
    top: 0,
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    paddingRight: 1,
  },
  fieldError: {
    marginTop: 6,
    fontSize: 12.5,
    color: '#dc2626',
    fontWeight: 500,
    lineHeight: 1.4,
  },
  eyeBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    padding: 0,
    width: 44,
    height: 44,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#64748b',
    lineHeight: 1,
  },
  submitBtn: {
    width: '100%',
    padding: '13px',
    background: 'linear-gradient(135deg, #1d4ed8 0%, #5a79c8 100%)',
    color: '#ffffff',
    border: 'none',
    borderRadius: 10,
    fontSize: 15,
    fontWeight: 700,
    letterSpacing: '0.01em',
    transition: 'opacity 0.15s ease, transform 0.12s ease, box-shadow 0.15s ease',
    boxShadow: '0 2px 8px rgba(29, 78, 216, 0.28)',
    fontFamily: 'inherit',
  },
  secureNote: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 22,
    fontSize: 12,
    color: '#64748b',
    fontWeight: 500,
    letterSpacing: '0.01em',
  },
};
