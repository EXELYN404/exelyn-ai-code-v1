import { ExelynMark } from "#/components/brand/exelyn-logo";
import { NavigationLink } from "#/components/shared/navigation-link";
import { cn } from "#/utils/utils";

const DEFAULT_SIZE = 26;

export type ExelynLogoButtonProps = {
  className?: string;
  logoClassName?: string;
  logoWidth?: number;
  /** Kept for call-site parity with the previous brand button. */
  logoHeight?: number;
};

/** Brand mark in the app shell that links back to the workspace home. */
export function ExelynLogoButton({
  className,
  logoClassName,
  logoWidth = DEFAULT_SIZE,
}: ExelynLogoButtonProps = {}) {
  return (
    <NavigationLink
      to="/conversations"
      aria-label="EXELYN AI"
      className={cn("flex items-center", className)}
    >
      <ExelynMark size={logoWidth} className={cn("shrink-0", logoClassName)} />
    </NavigationLink>
  );
}
