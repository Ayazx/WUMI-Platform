import styles from "./workspace.module.css";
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
    ...(hasMultipleFacilities ? [{
      href: "#active-facility",
      title: "Choose facility",
      description: "Select your facility in the switcher and confirm the change.",
      emphasis: "primary" as const,
    }] : []),
    {
      href: "/staff",
      title: "Accept staff invitation",
      description:
        "Enter an invite code from your facility administrator to join a desk.",
      emphasis: hasMultipleFacilities ? "default" : "primary",
    },
    {
      href: "/onboarding/register-organization",
      title: "Register an organization",
      description:
        "Apply to onboard a new clinic, hospital, laboratory, or pharmacy.",
    },
    {
      href: "/sessions",
      title: "Signed-in devices",
      description: "Review your signed-in devices and security status.",
    },
  ];

  return (
    <div className={styles.layout}>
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
