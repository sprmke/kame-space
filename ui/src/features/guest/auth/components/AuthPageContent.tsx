import { useEffect, useState } from 'react';

import { Link } from 'react-router-dom';

import { AlertCircle, ArrowLeft } from 'lucide-react';

import type { AuthPageConfig } from '@/features/guest/auth/config/auth-page-config';
import {
  AUTH_CAPTCHA_UNAVAILABLE_MESSAGE,
  isAuthCaptchaTokenMissing,
} from '@/features/guest/auth/lib/authCaptchaToken';
import { classifyAuthFailure } from '@/features/guest/auth/lib/authFailureReason';

import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { SignInLegalNotice } from '@/components/legal/LegalNoticePresets';
import { useCaptchaToken } from '@/components/security/useCaptchaToken';
import { Button } from '@/components/ui/button';
import { SpinnerIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FORM_PLACEHOLDERS } from '@/lib/constants/formPlaceholders';
import { captureAppEvent } from '@/lib/posthog/capture';
import { cn } from '@/lib/utils';

import { AuthDivider } from './AuthDivider';
import { OtpCodeInput } from './OtpCodeInput';

import type { AuthError } from '@supabase/supabase-js';

type Step = 'email' | 'otp';

const RESEND_COOLDOWN_SECONDS = 30;

export interface AuthPageActions {
  sendEmailOtp: (email: string, captchaToken?: string) => Promise<AuthError | null>;
  verifyEmailOtp: (email: string, code: string) => Promise<AuthError | null>;
  signInWithGoogle: () => void | Promise<void>;
  googleLoading?: boolean;
  /** Dev-only password sign-in for the seeded local test account. */
  testLogin?: { email: string } | null;
  testLoginLabel?: string;
  onTestLogin?: () => Promise<AuthError | null>;
  testLoginLoading?: boolean;
  /**
   * Page-level failure (OAuth return, workspace list miss). Shown under Continue so it
   * does not read as an email-field error.
   */
  bannerError?: string | null;
}

interface AuthPageContentProps {
  config: AuthPageConfig;
  actions: AuthPageActions;
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function AuthPageContent({ config, actions }: AuthPageContentProps) {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const captcha = useCaptchaToken({ action: 'auth-email-otp' });

  const busy =
    isSending || isVerifying || Boolean(actions.googleLoading) || Boolean(actions.testLoginLoading);

  useEffect(() => {
    if (step !== 'otp' || resendCooldown <= 0) return;
    const timer = setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [step, resendCooldown]);

  /**
   * Every failed attempt is an outcome, so it goes to PostHog and never to Sentry: a mistyped
   * code is not something an engineer fixes. The reason enum separates user error from a
   * broken provider.
   */
  const trackAuthFailure = (method: 'otp', error: { message?: string } | null | undefined) => {
    captureAppEvent('auth_failed', { method, reason: classifyAuthFailure(error?.message) });
  };

  const handleContinueEmail = async () => {
    const trimmed = email.trim();
    if (!trimmed || !isValidEmail(trimmed)) {
      setError('Enter a valid email address');
      return;
    }
    setError(null);
    setIsSending(true);
    const captchaToken = await captcha.ensureToken();
    if (isAuthCaptchaTokenMissing(captchaToken)) {
      captcha.reset();
      setIsSending(false);
      setError(AUTH_CAPTCHA_UNAVAILABLE_MESSAGE);
      return;
    }
    const otpError = await actions.sendEmailOtp(trimmed, captchaToken);
    captcha.reset();
    setIsSending(false);
    if (otpError) {
      trackAuthFailure('otp', otpError);
      setError(otpError.message);
      return;
    }
    setCode('');
    setStep('otp');
    setResendCooldown(RESEND_COOLDOWN_SECONDS);
  };

  const handleVerifyCode = async (codeOverride?: string) => {
    if (isVerifying) return;
    const trimmedCode = (codeOverride ?? code).trim();
    if (!trimmedCode) {
      setError('Enter the code from your email');
      return;
    }
    setError(null);
    setIsVerifying(true);
    const verifyError = await actions.verifyEmailOtp(email.trim(), trimmedCode);
    setIsVerifying(false);
    if (verifyError) {
      trackAuthFailure('otp', verifyError);
      setError(verifyError.message);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || isSending) return;
    setError(null);
    setIsSending(true);
    const captchaToken = await captcha.ensureToken();
    if (isAuthCaptchaTokenMissing(captchaToken)) {
      captcha.reset();
      setIsSending(false);
      setError(AUTH_CAPTCHA_UNAVAILABLE_MESSAGE);
      return;
    }
    const otpError = await actions.sendEmailOtp(email.trim(), captchaToken);
    captcha.reset();
    setIsSending(false);
    if (otpError) {
      trackAuthFailure('otp', otpError);
      setError(otpError.message);
      return;
    }
    setResendCooldown(RESEND_COOLDOWN_SECONDS);
  };

  return (
    <div className="animate-in fade-in-50 duration-500">
      {step === 'otp' ? (
        <button
          type="button"
          onClick={() => {
            setStep('email');
            setCode('');
            setError(null);
          }}
          className="text-muted-foreground hover:text-foreground mb-6 flex min-h-[44px] items-center gap-1.5 text-sm font-medium transition-colors"
        >
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          Back
        </button>
      ) : null}

      <div className={cn(step === 'otp' ? 'mb-6 text-center' : 'mb-8')}>
        {step === 'email' ? (
          <div className="bg-primary/10 text-brand-ink mb-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
            <span>{config.badge}</span>
          </div>
        ) : null}

        {step === 'otp' ? (
          <>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Enter your code</h1>
            <p className="text-muted-foreground mt-2">
              We sent a code to <span className="text-foreground font-medium">{email}</span>
            </p>
          </>
        ) : (
          <>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{config.title}</h1>
            <p className="text-muted-foreground mt-2">{config.subtitle}</p>
          </>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <div>
          {step === 'email' ? (
            <>
              <Label htmlFor="auth-email" className="sr-only">
                Email
              </Label>
              <Input
                id="auth-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder={FORM_PLACEHOLDERS.email}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                disabled={busy}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'auth-field-error' : undefined}
                className="rounded-xl text-base"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleContinueEmail();
                }}
              />
            </>
          ) : (
            <OtpCodeInput
              value={code}
              onChange={setCode}
              onComplete={(value) => void handleVerifyCode(value)}
              onEnter={() => void handleVerifyCode()}
              disabled={busy}
              error={Boolean(error)}
            />
          )}
          {error ? (
            <p id="auth-field-error" className="text-destructive mt-1.5 text-sm" role="alert">
              {error}
            </p>
          ) : null}
          {/* Nested in the field group so a collapsed Turnstile does not double flex gap. */}
          {captcha.widget}
        </div>

        <Button
          type="button"
          className="h-12 w-full rounded-xl text-[15px] font-semibold sm:h-11 sm:text-sm"
          disabled={busy}
          onClick={() => void (step === 'email' ? handleContinueEmail() : handleVerifyCode())}
        >
          {isSending || isVerifying ? (
            <SpinnerIcon className="size-5" />
          ) : step === 'email' ? (
            'Continue'
          ) : (
            'Verify'
          )}
        </Button>

        {actions.bannerError ? (
          <div
            className="border-destructive/20 bg-destructive/5 text-destructive flex items-start gap-2.5 rounded-xl border px-3 py-2.5"
            role="alert"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p className="text-[13px] leading-snug">{actions.bannerError}</p>
          </div>
        ) : null}

        {step === 'email' ? (
          <div className="flex flex-col gap-3 pt-1">
            <AuthDivider text="or" />
            <GoogleSignInButton
              onClick={() => void actions.signInWithGoogle()}
              disabled={busy}
              loading={actions.googleLoading}
            />
            {import.meta.env.DEV && actions.testLogin ? (
              <Button
                type="button"
                variant="outline"
                className="h-12 w-full rounded-xl text-[15px] font-semibold sm:h-11 sm:text-sm"
                disabled={busy}
                title={`Sign in as ${actions.testLogin.email}`}
                onClick={() => void actions.onTestLogin?.()}
              >
                {actions.testLoginLoading ? (
                  <SpinnerIcon className="size-5" />
                ) : (
                  (actions.testLoginLabel ?? 'Use local test account')
                )}
              </Button>
            ) : null}
            {/* Under Google, next to the actions that bind the user, not under the host switch. */}
            <SignInLegalNotice />
          </div>
        ) : (
          <button
            type="button"
            disabled={busy || resendCooldown > 0}
            onClick={() => void handleResend()}
            className="text-muted-foreground hover:text-foreground mx-auto flex min-h-[44px] items-center text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50"
          >
            {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend code'}
          </button>
        )}
      </div>

      {step === 'email' ? (
        <p className="text-muted-foreground mt-8 text-center text-sm">
          {config.otherPrompt}{' '}
          <Link
            to={config.otherHref}
            className="text-brand-ink hover:text-brand-ink/80 font-semibold transition-colors"
          >
            {config.otherLinkLabel}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
