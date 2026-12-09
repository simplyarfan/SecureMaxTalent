"use client";

import React, { Component, ErrorInfo, ReactNode } from "react";
import { AlertCircle, RefreshCw, Home } from "lucide-react";

/**
 * Error Boundary Props
 */
interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  boundaryId?: string;
}

/**
 * Error Boundary State
 */
interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorId: string | null;
}

/**
 * Error Boundary Component for Careers Portal
 *
 * Catches JavaScript errors in child components and displays a user-friendly error message.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorId: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    const errorId = `ERR_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    return { hasError: true, error, errorId };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error("Error Boundary caught an error:", {
      errorId: this.state.errorId,
      boundaryId: this.props.boundaryId,
      error: error.message,
      stack: error.stack,
    });

    this.props.onError?.(error, errorInfo);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, error: null, errorId: null });
  };

  private handleGoHome = (): void => {
    window.location.href = "/";
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      const isDev = process.env.NODE_ENV === "development";

      return (
        <div className="flex min-h-[400px] items-center justify-center p-6">
          <div className="w-full max-w-md rounded-[20px] border border-line bg-white p-7 shadow-[0_1px_2px_rgba(11,11,15,0.04),0_12px_32px_-12px_rgba(11,11,15,0.12)]">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary/[0.08]">
              <AlertCircle className="h-5 w-5 text-primary" aria-hidden="true" />
            </div>
            <h2 className="mt-5 text-[20px] font-semibold tracking-[-0.02em] text-ink">Something went wrong</h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-ink-muted">
              This part of the page didn&apos;t load. Try again, or head back to open roles.
            </p>

            {this.state.errorId && (
              <p className="mt-4 text-[12px] text-ink-soft">
                Reference <code className="font-mono text-ink-muted">{this.state.errorId}</code>
              </p>
            )}

            {isDev && this.state.error && (
              <details className="mt-4 overflow-hidden rounded-xl border border-line">
                <summary className="cursor-pointer px-4 py-2.5 text-[13px] font-medium text-ink-muted hover:text-ink">
                  Technical details
                </summary>
                <div className="border-t border-line px-4 py-3">
                  <p className="mb-2 text-[13px] font-medium text-primary">{this.state.error.message}</p>
                  {this.state.error.stack && (
                    <pre className="max-h-40 overflow-auto whitespace-pre-wrap text-[12px] text-ink-muted">
                      {this.state.error.stack}
                    </pre>
                  )}
                </div>
              </details>
            )}

            <div className="mt-6 flex flex-wrap gap-2">
              <button type="button" onClick={this.handleRetry} className="btn-primary">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </button>
              <button type="button" onClick={this.handleReload} className="btn-secondary">
                Reload page
              </button>
              <button type="button" onClick={this.handleGoHome} className="btn-ghost">
                <Home className="h-4 w-4" aria-hidden="true" />
                Open roles
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

/**
 * Page Error Boundary - Wrapper for portal pages
 */
export function PageErrorBoundary({
  children,
  pageName,
}: {
  children: ReactNode;
  pageName?: string;
}) {
  return (
    <ErrorBoundary boundaryId={`page_${pageName || "unknown"}`}>
      {children}
    </ErrorBoundary>
  );
}

