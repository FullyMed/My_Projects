import { Button, buttonVariants } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n";
import { useQueryString } from "@/lib/query-string";
import { isReloading } from "@/lib/stale-chunk";
import { Home, RefreshCw, TriangleAlert } from "lucide-react";
import { Component, type ReactNode } from "react";
import { Link, useLocation } from "wouter";

function ErrorMessage() {
  const { t } = useLanguage();

  return (
    <div role="alert" className="flex-1 flex flex-col items-center justify-center px-4 py-16 text-center">
      <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-6">
        <TriangleAlert className="w-8 h-8 text-primary" aria-hidden="true" />
      </div>
      <h1 className="text-xl font-bold text-foreground mb-2">{t("loadErrorTitle")}</h1>
      <p className="text-sm text-muted-foreground mb-8 max-w-md">{t("loadErrorBody")}</p>
      <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
        <Button size="lg" onClick={() => window.location.reload()}>
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          {t("tryAgain")}
        </Button>
        <Link href="/" className={buttonVariants({ variant: "outline", size: "lg" })}>
          <Home className="w-4 h-4" aria-hidden="true" />
          {t("backToHome")}
        </Link>
      </div>
    </div>
  );
}

// React has no hook for catching render errors, so this one has to be a class.
class Boundary extends Component<{ location: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  // Another page, or another search, may work fine, so one failure doesn't block the rest of the app.
  componentDidUpdate(previous: { location: string }) {
    if (this.state.failed && previous.location !== this.props.location) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return isReloading() ? null : <ErrorMessage />;
  }
}

/** Shows a message inside the layout when a page can't load or crashes, instead of a blank screen. */
export function ErrorBoundary({ children }: { children: ReactNode }) {
  const [path] = useLocation();
  const search = useQueryString();
  return <Boundary location={path + search}>{children}</Boundary>;
}
