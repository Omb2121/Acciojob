import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep real error visible for debugging without blanking the UI
    console.error('[Krikbuzz ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[#040812] p-6 text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-amber-400/35 bg-[#071326] p-6 text-center space-y-4 shadow-2xl">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-lg font-bold text-white">Stadium View Needs a Reload</h1>
            <p className="text-xs text-slate-400">{this.state.message}</p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-primary w-full justify-center"
          >
            <RotateCw className="h-4 w-4" />
            Reload Stadium
          </button>
        </div>
      </div>
    );
  }
}
