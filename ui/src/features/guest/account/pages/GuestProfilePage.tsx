import { Link } from 'react-router-dom';

import { Facebook, Instagram, Mail, Phone, Twitter } from 'lucide-react';

import { GuestProfileForm } from '@/features/guest/account/components/GuestProfileForm';
import { GuestPushNotificationsCard } from '@/features/guest/account/components/GuestPushNotificationsCard';
import { useGuestSignOut } from '@/features/guest/account/hooks/useGuestSignOut';
import {
  GUEST_ACCOUNT_FAVORITES_PATH,
  GUEST_ACCOUNT_HELP_PATH,
  GUEST_ACCOUNT_MESSAGES_PATH,
  GUEST_ACCOUNT_REVIEWS_PATH,
  GUEST_ACCOUNT_SETTINGS_PATH,
  GUEST_ACCOUNT_TICKETS_PATH,
  GUEST_ACCOUNT_TRIPS_PATH,
  GUEST_ACCOUNT_VOUCHERS_PATH,
} from '@/features/guest/account/lib/guestAccountPaths';
import { ModeSwitcher } from '@/features/guest/marketing/shared/components/ModeSwitcher';
import { useModeSwitchTransition } from '@/features/guest/marketing/shared/context/ModeSwitchTransitionContext';
import {
  marketingCompanyLinks,
  marketingContactPhone,
  marketingHostLinks,
  marketingLegalLinks,
  marketingSocialLinks,
} from '@/features/guest/marketing/shared/lib/marketingSiteLinks';

import { ListRow } from '@/components/mobile/native/ListRow';
import { ListSection } from '@/components/mobile/native/ListSection';
import { AppInfoCard } from '@/components/pwa/AppInfoCard';
import { InstallAppEntry } from '@/components/pwa/InstallAppEntry';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { useIsBelowLg } from '@/hooks/useMediaQuery';
import { PLATFORM_CONTACT_EMAIL, platformCopyrightLine } from '@/lib/platformBranding';
import { publicPageTitle, usePageTitle } from '@/lib/pageTitle';

const socialIcons = { Facebook, Instagram, Twitter } as const;

export function GuestProfilePage() {
  usePageTitle(publicPageTitle('Account'));
  const isMobile = useIsBelowLg();
  const signOut = useGuestSignOut();
  const { switchMode, isTransitioning } = useModeSwitchTransition();

  if (isMobile) {
    return (
      <div className="space-y-4">
        <GuestProfileForm />

        <ListSection title="Account">
          <Link to={GUEST_ACCOUNT_TRIPS_PATH} className="block">
            <ListRow title="Trips" chevron />
          </Link>
          <Link to={GUEST_ACCOUNT_MESSAGES_PATH} className="block">
            <ListRow title="Messages" chevron />
          </Link>
          <Link to={GUEST_ACCOUNT_VOUCHERS_PATH} className="block">
            <ListRow title="Vouchers" chevron />
          </Link>
          <Link to={GUEST_ACCOUNT_FAVORITES_PATH} className="block">
            <ListRow title="Saved" chevron />
          </Link>
          <Link to={GUEST_ACCOUNT_REVIEWS_PATH} className="block">
            <ListRow title="Reviews" chevron />
          </Link>
          <Link to={GUEST_ACCOUNT_TICKETS_PATH} className="block">
            <ListRow title="Tickets" chevron />
          </Link>
        </ListSection>

        <ListSection title="Help">
          <Link to={GUEST_ACCOUNT_HELP_PATH} className="block">
            <ListRow title="Help" chevron />
          </Link>
          <Link to={GUEST_ACCOUNT_SETTINGS_PATH} className="block">
            <ListRow title="Settings" chevron />
          </Link>
        </ListSection>

        <ListSection title="Company">
          {marketingCompanyLinks.map((link) => (
            <Link key={link.href} to={link.href} className="block">
              <ListRow title={link.label} chevron />
            </Link>
          ))}
          {marketingHostLinks.map((link) => (
            <Link
              key={link.href}
              to={link.href}
              className="block"
              onClick={
                link.switchesToHost
                  ? (event) => {
                      if (isTransitioning) return;
                      event.preventDefault();
                      switchMode('host');
                    }
                  : undefined
              }
            >
              <ListRow title={link.label} chevron />
            </Link>
          ))}
        </ListSection>

        <ListSection title="Legal">
          {marketingLegalLinks.map((link) => (
            <Link key={link.href} to={link.href} className="block">
              <ListRow title={link.label} chevron />
            </Link>
          ))}
        </ListSection>

        <ListSection title="App">
          <div className="border-hairline flex items-center gap-2 border-b px-3 py-2">
            <ThemeToggle
              variant="icon"
              className="border-border/60 bg-muted text-muted-foreground size-10 shrink-0 rounded-lg shadow-none [&_svg]:size-4"
            />
            <ModeSwitcher className="min-w-0 flex-1" />
          </div>
          <div className="px-1 py-1">
            <InstallAppEntry
              variant="menu-item"
              className="hover:bg-muted/60 text-foreground h-auto min-h-11 w-full justify-start gap-3 px-2 text-sm font-medium"
            />
          </div>
        </ListSection>

        <section aria-label="Contact and social links" className="space-y-2">
          <div className="border-hairline bg-card rounded-native-row overflow-hidden border">
            <a
              href={`mailto:${PLATFORM_CONTACT_EMAIL}`}
              className="border-hairline flex min-h-14 items-center gap-3 border-b px-4 py-2.5 text-sm"
            >
              <Mail className="text-primary size-4 shrink-0" aria-hidden />
              <span className="min-w-0 truncate">{PLATFORM_CONTACT_EMAIL}</span>
            </a>
            {marketingContactPhone ? (
              <a
                href={marketingContactPhone.href}
                className="border-hairline flex min-h-14 items-center gap-3 border-b px-4 py-2.5 text-sm"
              >
                <Phone className="text-primary size-4 shrink-0" aria-hidden />
                <span className="min-w-0 truncate">{marketingContactPhone.label}</span>
              </a>
            ) : null}
            {marketingSocialLinks.length > 0 ? (
              <div className="flex items-center gap-2 px-3 py-2">
                {marketingSocialLinks.map((social) => {
                  const Icon = socialIcons[social.label];
                  return (
                    <a
                      key={social.label}
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={social.label}
                      className="text-muted-foreground hover:text-foreground flex min-h-11 min-w-11 items-center justify-center rounded-full transition-colors"
                    >
                      <Icon className="size-5" aria-hidden />
                    </a>
                  );
                })}
              </div>
            ) : null}
          </div>
          <p className="text-muted-foreground px-1 text-center text-xs">
            {platformCopyrightLine()}
          </p>
        </section>

        <GuestPushNotificationsCard />
        <AppInfoCard />

        <button
          type="button"
          onClick={() => void signOut()}
          className="border-destructive/25 bg-destructive/5 text-destructive hover:bg-destructive/10 flex min-h-11 w-full items-center justify-center rounded-xl border px-3 py-2 text-sm font-medium"
        >
          Sign out
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-3 sm:gap-4">
      <GuestProfileForm />
      <GuestPushNotificationsCard />
      {/*
        Intentionally hidden (2026-11-22): self-serve Download my data / Delete my account
        is not a guest-facing priority yet. Keep GuestPrivacyCard mounted-ready so we can
        re-enable by uncommenting the import + render below. Edge `data-subject-request`
        remains available for operator / future UI use.
        import { GuestPrivacyCard } from '@/features/guest/account/components/GuestPrivacyCard';
        <GuestPrivacyCard />
      */}
      <AppInfoCard />
    </div>
  );
}
