import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { api } from '../api';
import { useAuth, useLanguage } from '../providers';
import { ErrorNotice, Field, SaveButton, useSubmit } from '../ui';
import { loginSchema, registerSchema } from '../../../shared/schemas';
export default function AuthPage({ register = false }: { register?: boolean }) {
  const auth = useAuth(),
    { t, lang, toggle } = useLanguage(),
    form = useSubmit(),
    location = useLocation(),
    [created, setCreated] = useState(false);
  if (auth.user) return <Navigate to="/dashboard" replace />;
  if (created) return <Navigate to="/login?registered=1" replace />;
  return (
    <div className="auth-shell">
      <aside className="auth-aside">
        <Link to="/" className="brand">
          ◇ IntelliAsset
        </Link>
        <div className="auth-story">
          <p className="eyebrow">PERSONAL WORKSPACE</p>
          <h1 className="auth-headline font-serif">
            A little order.
            <br />
            <em className="text-[#347bb8]">A lot of clarity.</em>
          </h1>
          <p className="auth-description">
            {t('Keep track of what you own, where it lives, and what needs a little care.')}
          </p>
          <svg className="auth-art" viewBox="0 0 560 235" fill="none" aria-hidden="true">
            <circle cx="285" cy="108" r="100" fill="#d9eafb" />
            <circle cx="285" cy="108" r="115" stroke="#bdd6ee" strokeDasharray="3 9" />
            <path d="M38 204H520" stroke="#668fb6" strokeWidth="2" strokeLinecap="round" />
            <path d="M65 207V220M491 207V220" stroke="#8bb1d5" strokeWidth="4" />
            <rect x="73" y="76" width="31" height="126" rx="4" fill="#407db5" />
            <path d="M83 91H95M83 96H95M83 184H95" stroke="#bdd8f2" strokeWidth="2" />
            <rect x="108" y="91" width="24" height="111" rx="3" fill="#a8c9e8" />
            <path d="M119 105V170" stroke="#6292be" strokeWidth="2" />
            <path d="M137 92L156 87L181 197L161 202Z" fill="#699bc8" />
            <path d="M149 108L157 145" stroke="#cfe4f7" strokeWidth="2" />
            <rect
              x="193"
              y="132"
              width="128"
              height="70"
              rx="9"
              fill="#f5faff"
              stroke="#8fb4d7"
              strokeWidth="2"
            />
            <path d="M211 132L220 117H250L260 132" fill="#699bc8" />
            <rect x="290" y="143" width="18" height="10" rx="3" fill="#8fb4d7" />
            <circle cx="251" cy="166" r="25" fill="#407db5" />
            <circle cx="251" cy="166" r="17" fill="#bdd8f2" stroke="#f5faff" strokeWidth="3" />
            <circle cx="246" cy="161" r="5" fill="#f5faff" />
            <path
              d="M346 148V113C346 85 391 85 391 113V148"
              stroke="#407db5"
              strokeWidth="9"
              strokeLinecap="round"
            />
            <rect x="336" y="130" width="16" height="42" rx="8" fill="#699bc8" />
            <rect x="386" y="130" width="16" height="42" rx="8" fill="#699bc8" />
            <path
              d="M368 167V201M345 202H390"
              stroke="#8fb4d7"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path d="M441 202L432 160H482L473 202Z" fill="#a8c9e8" />
            <path d="M457 165V95" stroke="#407db5" strokeWidth="3" />
            <path d="M456 135C426 134 421 111 423 99C448 99 459 117 456 135Z" fill="#699bc8" />
            <path d="M458 116C459 89 477 77 497 77C495 101 478 116 458 116Z" fill="#8fb4d7" />
            <path d="M445 53L449 43L453 53L463 57L453 61L449 71L445 61L435 57Z" fill="#8fb4d7" />
            <circle cx="184" cy="57" r="4" fill="#699bc8" />
          </svg>
          <div className="auth-features">
            {[
              ['◇', 'Keep it organized'],
              ['⌖', 'Know where it lives'],
              ['◷', 'Care at the right time'],
            ].map(([icon, label]) => (
              <div key={label}>
                <span aria-hidden="true">{icon}</span>
                <p>{t(label)}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="auth-aside-footer">
          <p className="eyebrow">YOUR THINGS, WELL KEPT.</p>
          <span>01 / INTELLIASSET</span>
        </div>
      </aside>
      <main className="auth-main">
        <button className="btn absolute right-6 top-6" onClick={toggle}>
          {lang === 'th' ? 'EN' : 'ไทย'}
        </button>
        <div key={register ? 'register' : 'login'} className="auth-form-wrap auth-card">
          <p className="brand mb-7 lg:hidden">◇ IntelliAsset</p>
          <div className="auth-symbol" aria-hidden="true">
            ◇
          </div>
          <p className="eyebrow">{t('Your workspace')}</p>
          <h1 className="mb-2 text-4xl font-semibold">
            {t(register ? 'Create account' : 'Welcome back')}
          </h1>
          <p className="mb-8 text-slate-500">
            {t(register ? 'A place for everything you own.' : 'Sign in to your workspace.')}
          </p>
          {location.search.includes('registered=1') && (
            <p role="status" className="note">
              {t('Account created. Sign in with your email and password.')}
            </p>
          )}
          <form
            onSubmit={(e) =>
              void form.submit(e, async (values) => {
                if (register) {
                  if (values.password !== values.confirm_password)
                    throw Error('Passwords do not match.');
                  await api.post('/auth/register', registerSchema.parse(values));
                  setCreated(true);
                } else {
                  const b = loginSchema.parse(values);
                  await auth.login(b.email, b.password);
                }
              })
            }
          >
            <fieldset disabled={form.busy} className="space-y-4">
              {register && (
                <>
                  <Field label="Full name" name="full_name" required />
                  <Field label="Username" name="username" required />
                </>
              )}
              <Field label="Email address" name="email" type="email" required />
              <Field label="Password" name="password" type="password" required />
              {register && (
                <Field label="Confirm password" name="confirm_password" type="password" required />
              )}
              <ErrorNotice message={form.error} />
              <div className="pt-3">
                <SaveButton busy={form.busy} label={register ? 'Create account' : 'Sign in'} />
              </div>
            </fieldset>
          </form>
          <p className="auth-switch mt-7 text-sm text-slate-500">
            {t(register ? 'Already have an account?' : 'New to IntelliAsset?')}{' '}
            <Link
              className="font-semibold text-[#2563a6] underline"
              to={register ? '/login' : '/register'}
            >
              {t(register ? 'Sign in' : 'Create account')}
            </Link>
          </p>
          <div className="auth-card-footer">
            <span aria-hidden="true">◇</span> {t('Your things. Your space.')}
          </div>
        </div>
      </main>
    </div>
  );
}
