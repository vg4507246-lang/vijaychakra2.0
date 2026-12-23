import React, { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI ErrorBoundary caught:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#070B14] text-slate-100 p-6">
          <div className="max-w-md w-full rounded-xl border border-slate-800 bg-[#0E1422] p-6 space-y-4">
            <h1 className="text-lg font-semibold font-display">Something went wrong</h1>
            <p className="text-sm text-zinc-400 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 transition-colors"
            >
              Reload VijayChakra
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
