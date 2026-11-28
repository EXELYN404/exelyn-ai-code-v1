import React from "react";

/** Public routes render outside the app shell, which owns the title tag. */
export function useDocumentTitle(title: string) {
  React.useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => {
      document.title = previous;
    };
  }, [title]);
}
