"use client";

import React from "react";
import { AlertOctagon, RotateCcw } from "lucide-react";

interface DemoErrorBoundaryProps {
  resetKey: string;
  apiUrl: string;
  children: React.ReactNode;
}

interface DemoErrorBoundaryState {
  hasError: boolean;
  errorName: string;
  errorMessage: string;
}

export class DemoErrorBoundary extends React.Component<
  DemoErrorBoundaryProps,
  DemoErrorBoundaryState
> {
  constructor(props: DemoErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorName: "", errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): DemoErrorBoundaryState {
    return {
      hasError: true,
      errorName: error.name || "Error",
      errorMessage: error.message || "Unhandled runtime exception",
    };
  }

  componentDidUpdate(prevProps: DemoErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorName: "", errorMessage: "" });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 p-4 text-left"
        >
          <div className="flex items-start gap-3">
            <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-[#EF4444]" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-red-200">
                  {this.state.errorName}
                </p>
                <span className="rounded bg-[#EF4444]/20 px-2 py-0.5 font-mono text-[13px] font-medium text-red-200">
                  ERROR BOUNDARY
                </span>
              </div>
              <p className="font-mono text-[13px] text-red-200 break-words">
                {this.state.errorMessage}
              </p>
              <div className="rounded bg-[#0B0F19]/80 px-3 py-2 font-mono text-[13px] text-slate-300 break-all">
                <div>Endpoint: {this.props.apiUrl}</div>
              </div>
              <button
                type="button"
                onClick={() =>
                  this.setState({
                    hasError: false,
                    errorName: "",
                    errorMessage: "",
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-red-400/30 bg-red-500/10 px-2.5 py-1 text-[13px] font-medium text-red-200 transition hover:bg-red-500/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry Render
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
