import { useState } from 'react';

import { motion } from 'framer-motion';
import {
  Baby,
  Ban,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Cigarette,
  Home,
  ListChecks,
  PartyPopper,
  PawPrint,
  Users,
  Volume2,
  type LucideIcon,
} from 'lucide-react';

import { CancellationPolicyDisplay } from '@/features/guest/marketing/properties/components/property-detail/CancellationPolicyDisplay';
import { GuestDialogShell } from '@/features/guest/marketing/shared/components/GuestDialogShell';

import type { ResolvedCancellationPolicyDisplay } from '@/features/dashboard/org/lib/cancellationPolicy';
import type { ResolvedHouseRule } from '@/features/dashboard/org/lib/propertyHouseRulesConstants';

import { Button } from '@/components/ui/button';

interface PropertyRulesProps {
  houseRules: ResolvedHouseRule[];
  maxGuests?: number | null;
  cancellationPolicy: ResolvedCancellationPolicyDisplay;
  showSafetySection?: boolean;
}

const DISPLAY_LIMIT = 6;

/** Stated as check-in / check-out facts in the overview panel, so they are not repeated here. */
const OVERVIEW_RULE_IDS = new Set(['check_in_after', 'check_out_before']);

const RULE_ICONS: Record<string, LucideIcon> = {
  check_in_after: Clock,
  check_out_before: Clock,
  quiet_hours: Volume2,
  no_smoking: Cigarette,
  no_parties: PartyPopper,
  no_shoes_inside: Ban,
  no_loud_music: Volume2,
  pets_allowed: PawPrint,
  no_pets: PawPrint,
  suitable_for_children: Baby,
  registered_guests_only: Users,
  security_cameras: Camera,
  self_check_in: Home,
  no_cooking_smelly_food: Ban,
};

const safetyFeatures = [
  'Smoke alarm',
  'Carbon monoxide alarm',
  'Fire extinguisher',
  'First aid kit',
  '24/7 security',
];

function ruleIcon(rule: ResolvedHouseRule): LucideIcon {
  return RULE_ICONS[rule.id] ?? ListChecks;
}

function HouseRuleRow({ rule }: { rule: ResolvedHouseRule }) {
  const Icon = ruleIcon(rule);

  return (
    <div className="flex min-w-0 items-start gap-3">
      <Icon
        className={`mt-0.5 h-5 w-5 shrink-0 ${
          rule.type === 'prohibited'
            ? 'text-red-600 dark:text-red-400'
            : rule.type === 'allowed'
              ? 'text-green-600 dark:text-green-400'
              : 'text-muted-foreground'
        }`}
        aria-hidden
      />
      <span className="text-foreground min-w-0 text-[15px]">{rule.text}</span>
    </div>
  );
}

function HouseRulesGrid({ rules }: { rules: ResolvedHouseRule[] }) {
  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {rules.map((rule) => (
        <HouseRuleRow key={rule.id} rule={rule} />
      ))}
    </div>
  );
}

export function PropertyRules({
  houseRules: allHouseRules,
  maxGuests,
  cancellationPolicy,
  showSafetySection = false,
}: PropertyRulesProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const houseRules = allHouseRules.filter((rule) => !OVERVIEW_RULE_IDS.has(rule.id));
  const previewRules = houseRules.slice(0, DISPLAY_LIMIT);

  return (
    <>
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="space-y-8"
      >
        <div className="space-y-4">
          <h2 className="text-foreground @xl:text-xl text-lg font-semibold">House rules</h2>

          {houseRules.length > 0 || maxGuests ? (
            <>
              <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                {maxGuests ? (
                  <div className="flex min-w-0 items-start gap-3">
                    <Users className="text-muted-foreground mt-0.5 h-5 w-5 shrink-0" aria-hidden />
                    <span className="text-foreground min-w-0 text-[15px]">
                      Maximum {maxGuests} guest{maxGuests !== 1 && 's'}
                    </span>
                  </div>
                ) : null}
                {previewRules.map((rule) => (
                  <HouseRuleRow key={rule.id} rule={rule} />
                ))}
              </div>

              {houseRules.length > DISPLAY_LIMIT ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(true)}
                  className="h-10 w-full gap-2 rounded-xl sm:w-auto"
                >
                  Show all {houseRules.length} house rules
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </Button>
              ) : null}
            </>
          ) : null}
        </div>

        {showSafetySection ? (
          <div className="space-y-4">
            <hr className="border-border @xl:mb-10 mb-7" />
            <h2 className="text-foreground @xl:text-xl text-lg font-semibold">Safety & property</h2>

            <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {safetyFeatures.map((feature) => (
                <div key={feature} className="flex min-w-0 items-start gap-3">
                  <Check
                    className="mt-0.5 h-5 w-5 shrink-0 text-green-600 dark:text-green-400"
                    aria-hidden
                  />
                  <span className="text-foreground min-w-0 text-[15px]">{feature}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="space-y-4">
          <hr className="border-border @xl:mb-10 mb-7" />
          <h2 className="text-foreground @xl:text-xl text-lg font-semibold">Cancellation policy</h2>
          <CancellationPolicyDisplay policy={cancellationPolicy} />
        </div>
      </motion.section>

      <GuestDialogShell
        open={modalOpen}
        onOpenChange={setModalOpen}
        title="House rules"
        sizeClassName="max-w-[min(calc(100vw-1.5rem),32rem)] sm:max-w-[min(90vw,32rem)]"
      >
        {maxGuests ? (
          <div className="mb-4 flex min-w-0 items-start gap-3">
            <Users className="text-muted-foreground mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            <span className="text-foreground min-w-0 text-[15px]">
              Maximum {maxGuests} guest{maxGuests !== 1 && 's'}
            </span>
          </div>
        ) : null}
        <HouseRulesGrid rules={houseRules} />
      </GuestDialogShell>
    </>
  );
}
