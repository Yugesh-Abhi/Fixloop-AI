import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Lock, Mail, PlayCircle } from 'lucide-react';
import { AuroraBackground } from '../../components/ui/AuroraBackground';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../context/AuthContext';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn, isConfigured } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const redirectTo = location.state?.from?.pathname || '/dashboard';

  function validate() {
    const nextErrors = {};
    if (!email.trim()) {
      nextErrors.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }

    if (!password) {
      nextErrors.password = 'Password is required.';
    } else if (password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError('');

    if (!validate()) return;

    setSubmitting(true);
    try {
      const { error } = await signIn({
        email: email.trim(),
        password,
      });

      if (error) {
        setServerError(error.message || 'Unable to sign in.');
        return;
      }

      navigate(redirectTo, { replace: true });
    } catch (err) {
      setServerError(err.message || 'Unexpected authentication error.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col justify-center px-4 py-12 sm:px-6">
      <AuroraBackground intensity="default" />

      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 flex items-center justify-between">
          <BrandLogo to="/" />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>
        </div>

        <Card glass>
          <CardContent className="pt-7">
            <div className="mb-6">
              <h1 className="text-2xl font-semibold tracking-tight text-white">Welcome back</h1>
              <p className="mt-1.5 text-sm text-slate-400">
                Sign in to access your FixLoop troubleshooting workspace.
              </p>
            </div>

            {!isConfigured && (
              <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200">
                <p className="font-semibold">Supabase Auth Not Configured</p>
                <p className="mt-1 text-amber-200/85">
                  Add <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                  <code className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code> in{' '}
                  <code className="font-mono">client/.env</code> to enable authentication, or
                  explore the{' '}
                  <Link to="/demo" className="underline hover:text-white">
                    Judge Demo
                  </Link>
                  .
                </p>
              </div>
            )}

            {serverError && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{serverError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <Input
                id="login-email"
                label="Work Email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                icon={Mail}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={errors.email}
              />

              <Input
                id="login-password"
                label="Password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                icon={Lock}
                showPasswordToggle
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={errors.password}
              />

              <Button type="submit" loading={submitting} className="w-full" size="lg">
                Sign In
              </Button>
            </form>

            <div className="mt-6 border-t border-white/[0.08] pt-5 text-center text-sm text-slate-400">
              Don&apos;t have an account?{' '}
              <Link to="/signup" className="font-medium text-[#8B75FF] hover:text-white">
                Create account
              </Link>
            </div>

            <div className="mt-4 text-center">
              <Link
                to="/demo"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-[#B6A7FF]"
              >
                <PlayCircle className="h-3.5 w-3.5" />
                Evaluating for the hackathon? View the read-only Judge Demo
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
