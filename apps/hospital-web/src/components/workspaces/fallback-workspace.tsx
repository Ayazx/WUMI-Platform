import { MotionEnter } from "@/components/motion/motion-enter";
import {
  ActionGrid,
  WorkspaceHeader,
  type ActionCardItem,
} from "./workspace-ui";

export function FallbackWorkspace({
  hasMultipleFacilities,
  email,
  role,
  aal,
}: {
  hasMultipleFacilities: boolean;
  email?: string | null;
  role?: string | null;
  aal?: string | null;
}) {
  const actions: ActionCardItem[] = [
    {
      href: "/staff",
      title: "Accept a Staff Invite",
      description:
        "Enter an invite code from your facility administrator to join a desk.",
      emphasis: "primary",
    },
    {
      href: "/onboarding/register-organization",
      title: "Register an Organization",
      description:
        "Apply to onboard a new clinic, hospital, laboratory, or pharmacy.",
    },
    {
      href: "/sessions",
      title: "Active Sessions",
      description: "Review your signed-in devices and security status.",
    },
  ];

  return (
    <div>
      <MotionEnter delayMs={0}>
        <WorkspaceHeader
          eyebrow="Wumi Workstation"
          title={
            hasMultipleFacilities ? "Select a facility" : "No active facility"
          }
          subtitle={
            hasMultipleFacilities
              ? "Choose a facility from the switcher above to open your role-specific workspace."
              : "Your account is not linked to an active facility yet. Accept a staff invite or register a new organization below."
          }
          email={email}
          role={role}
          aal={aal}
        />
      </MotionEnter>

      <MotionEnter delayMs={60}>
        <ActionGrid heading="Get started" items={actions} />
      </MotionEnter>
    </div>
  );
}
