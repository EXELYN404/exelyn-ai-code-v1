import { describe, expect, it } from "vitest";
import routes from "#/routes";

describe("root index route", () => {
  it("serves the EXELYN AI landing page at the deployment root", () => {
    const indexRoute = routes.find((route) => route.index);

    expect(indexRoute?.file).toBe("routes/landing.tsx");
  });

  it("keeps the marketing and auth routes outside the app shell", () => {
    const publicFiles = routes
      .filter((route) => !("children" in route && route.children))
      .map((route) => ("file" in route ? route.file : undefined));

    expect(publicFiles).toEqual(
      expect.arrayContaining([
        "routes/landing.tsx",
        "routes/login.tsx",
        "routes/register.tsx",
        "routes/forgot-password.tsx",
        "routes/reset-password.tsx",
      ]),
    );
  });

  it("moves the pinned-home entry point to /conversations", () => {
    const rootLayout = routes.find(
      (route) => "file" in route && route.file === "routes/root-layout.tsx",
    );

    expect(rootLayout).toBeDefined();
    expect(
      rootLayout?.children?.some((route) => route.index),
    ).toBeFalsy();
  });
});
