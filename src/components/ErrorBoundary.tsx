import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'Something unexpected happened while loading Quarter.';
    if (error?.message) {
      try {
        const parsed = JSON.parse(error.message) as { error?: string };
        if (parsed.error) {
          readable = parsed.error;
        }
      } catch {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application boundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center p-6 bg-[#F5F6F7] dark:bg-[#0D1014] text-[#111827] dark:text-[#F3F5F8]">
          <div className="w-full max-w-md bg-white dark:bg-[#14181E] border border-[#E4E7EC] dark:border-[#252B34] rounded-xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle
                className="w-5 h-5 text-[#991B1B] dark:text-[#FCA5A5] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <h1 className="font-display text-lg font-medium">
                  Unable to load workspace
                </h1>
                <p className="mt-1 text-sm text-[#4B5563] dark:text-[#A8B2C1] break-words leading-relaxed">
                  {this.state.message}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#14532D] hover:bg-[#166534] dark:bg-[#1E6F43] dark:hover:bg-[#23824F] rounded-lg transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reload Quarter</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
