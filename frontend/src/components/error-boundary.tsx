import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, type ReactNode } from "react";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack?: string }) {
    console.error("ErrorBoundary caught:", error, info);
  }

  reset = () => this.setState({ error: null });

  render() {
    if (!this.state.error) return this.props.children;
    const e = this.state.error;
    return (
      <div className="mx-auto mt-8 max-w-2xl">
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              Something went wrong
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              The page hit a rendering error. The file data may be incompatible with the
              current version of the application.
            </p>
            <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 text-xs">
              {e.name}: {e.message}
              {e.stack && "\n\n" + e.stack.split("\n").slice(0, 6).join("\n")}
            </pre>
            <div className="flex gap-2">
              <Button variant="outline" onClick={this.reset}>
                <RotateCcw className="h-4 w-4" />
                Retry
              </Button>
              <Button variant="outline" asChild>
                <a href="/">Back to library</a>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Tip: if you loaded this file with an earlier version, re-import it from the
              library to update its format.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }
}
