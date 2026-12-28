import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#080808] px-6 text-[#F4F2EE]">
          <div className="w-full max-w-md border border-white/10 bg-[#121214] p-8 text-center">
            <p className="font-mono text-xs tracking-widest text-[#C9A96E]">
              Application Notice
            </p>
            <h1 className="mt-3 font-display text-3xl font-normal text-[#F4F2EE]">
              Unable to render this view
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#9A968F]">
              Please reload the page to restore your session. If the issue persists, verify your network or account permissions.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 border border-[#C9A96E]/60 bg-[#C9A96E] px-6 py-2.5 text-xs font-medium text-[#080808] transition-colors hover:bg-[#D8BA82]"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
