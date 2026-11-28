import { useCallback, useEffect, useState } from 'react';

import { ArrowLeft } from 'lucide-react';

import { AuthDivider } from '@/features/guest/auth/components/AuthDivider';
import { useGuestAuthActions } from '@/features/guest/auth/hooks/useGuestAuthActions';
import {
  AUTH_CAPTCHA_UNAVAILABLE_MESSAGE,
  isAuthCaptchaTokenMissing,
} from '@/features/guest/auth/lib/authCaptchaToken';

import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { KameSpaceBrandIcon } from '@/components/branding/KameSpaceBrandIcon';
import { SignInLegalNotice } from '@/components/legal/LegalNoticePresets';
import { useCaptchaToken } from '@/components/security/useCaptchaToken';
import { Button } from '@/components/ui/button';
import { SpinnerIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ResponsiveModal,
  ResponsiveModalContent,
  ResponsiveModalTitle,
} from '@/components/ui/responsive-modal';
import { FORM_PLACEHOLDERS } from '@/lib/constants/formPlaceholders';
import { cn } from '@/lib/utils';

type Step = 'email' | 'otp';

interface GuestAuthModalProps {
  open: boolean;
  /** Voluntary sign-in (header) may dismiss; `requireGuestAuth` gates set this false. */
  dismissible?: boolean;
  onOpenChange: (open: boolean) => void;
  oauthRedirectPath: string;
}

export function GuestAuthModal({
  open,
  dismissible = true,
  onOpenChange,
  oauthRedirectPath,
}: GuestAuthModalProps) {
  const { sendEmailOtp, verifyEmailOtp, signInWithGoogle } = useGuestAuthActions();
  const captcha = useCaptchaToken({ action: 'auth-email-otp' });
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSigningInWithGoogle, setIsSigningInWithGoogle] = useState(false);

  const resetForm = useCallback(() => {
    setStep('email');
    setEmail('');
    setCode('');
    setError(null);
    setIsSending(false);
    setIsVerifying(false);
    setIsSigningInWithGoogle(false);
  }, []);

  useEffect(() => {
    if (!open) resetForm();
  }, [open, resetForm]);

  const handleContinueEmail = async () => {
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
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
    const otpError = await sendEmailOtp(trimmed, captchaToken);
    captcha.reset();
    setIsSending(false);
    if (otpError) {
      setError(otpError.message);
      return;
    }
    setStep('otp');
  };

  const handleVerifyCode = async () => {
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setError('Enter the code from your email');
      return;
    }
    setError(null);
    setIsVerifying(true);
    const verifyError = await verifyEmailOtp(email, trimmedCode);
    setIsVerifying(false);
    if (verifyError) {
      setError(verifyError.message);
      return;
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setIsSigningInWithGoogle(true);
    const oauthError = await signInWithGoogle(oauthRedirectPath);
    if (oauthError) {
      setError(oauthError.message);
      setIsSigningInWithGoogle(false);
    }
  };

  const busy = isSending || isVerifying || isSigningInWithGoogle;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && !dismissible) return;
    onOpenChange(nextOpen);
  };

  const blockDismiss = (event: Event) => {
    if (dismissible) return;
    event.preventDefault();
  };

  return (
    <ResponsiveModal open={open} onOpenChange={handleOpenChange}>
      <ResponsiveModalContent
        sheetLayout="split"
        /*
         * No absolute X: DialogHeader's close gutter (pr-12) shifts a centered
         * brand header left. Dismissible sessions close via overlay / Escape /
         * sheet drag instead.
         */
        showCloseButton={false}
        disableDrag={!dismissible}
        onInteractOutside={dismissible ? undefined : blockDismiss}
        onPointerDownOutside={dismissible ? undefined : blockDismiss}
        onEscapeKeyDown={dismissible ? undefined : blockDismiss}
        className="gap-0 p-0 sm:max-w-[min(calc(100vw-1.5rem),26rem)]"
      >
        {/*
          Plain header (not ResponsiveModalHeader / DialogHeader) so the
          absolute-close gutter never unbalances the centered brand stack.
        */}
        <div className="border-border/60 shrink-0 border-b px-5 pb-5 pt-6 text-center sm:px-7 sm:pb-6 sm:pt-7">
          <div className="mx-auto flex w-full flex-col items-center gap-3">
            <KameSpaceBrandIcon className="size-12" />
            <ResponsiveModalTitle className="text-center text-lg font-bold tracking-tight sm:text-xl">
              {step === 'email' ? 'Log in or sign up' : 'Confirm your email'}
            </ResponsiveModalTitle>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7 sm:py-6">
          {step === 'otp' && (
            <button
              type="button"
              onClick={() => {
                setStep('email');
                setCode('');
                setError(null);
              }}
              className="text-muted-foreground hover:text-foreground flex min-h-[44px] items-center gap-1.5 text-sm font-medium transition-colors"
            >
              <ArrowLeft className="size-4 shrink-0" aria-hidden />
              Back
            </button>
          )}

          {step === 'email' ? (
            <div className="space-y-2">
              <Label htmlFor="guest-auth-email" className="sr-only">
                Email
              </Label>
              <Input
                id="guest-auth-email"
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
                className="h-12 rounded-xl text-base sm:h-11"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) void handleContinueEmail();
                }}
              />
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-muted-foreground text-center text-sm">{email}</p>
              <Label htmlFor="guest-auth-code" className="sr-only">
                Verification code
              </Label>
              <Input
                id="guest-auth-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="Enter code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (error) setError(null);
                }}
                disabled={busy}
                className="h-12 rounded-xl text-center text-base tracking-widest sm:h-11"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) void handleVerifyCode();
                }}
              />
            </div>
          )}

          {/* Kept mounted on both steps so Resend (OTP step) still has a fresh single-use token. */}
          {captcha.widget}

          {error ? (
            <p className="text-destructive -mt-2 text-center text-sm" role="alert">
              {error}
            </p>
          ) : null}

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

          {step === 'email' ? (
            <>
              <AuthDivider text="or" className="my-0" />
              <GoogleSignInButton
                onClick={() => void handleGoogleSignIn()}
                disabled={busy}
                loading={isSigningInWithGoogle}
              />
              <SignInLegalNotice />
            </>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleContinueEmail()}
              className={cn(
                'text-muted-foreground hover:text-foreground mx-auto flex min-h-[44px] items-center text-sm font-medium transition-colors',
                busy && 'pointer-events-none opacity-50'
              )}
            >
              Resend code
            </button>
          )}
        </div>
      </ResponsiveModalContent>
    </ResponsiveModal>
  );
}
