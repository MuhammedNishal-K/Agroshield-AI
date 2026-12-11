import React from 'react';

export function BrandLogo({
  size = 32,
  inverted = false,
}: {
  size?: number;
  inverted?: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M20 3L6 8.8V19.2C6 28.1 11.9 35.1 20 38C28.1 35.1 34 28.1 34 19.2V8.8L20 3Z"
        fill={inverted ? '#10B981' : '#0D3B2A'}
      />
      <path
        d="M20 6.2L9.2 10.7V19.1C9.2 26.2 13.8 31.8 20 34.4C26.2 31.8 30.8 26.2 30.8 19.1V10.7L20 6.2Z"
        fill={inverted ? '#064E3B' : '#14532D'}
      />
      <path
        d="M20 11.5C15.6 14.3 13.5 18.8 14.8 23.4C15.5 25.8 17.5 27.6 20 28.3C22.5 27.6 24.5 25.8 25.2 23.4C26.5 18.8 24.4 14.3 20 11.5Z"
        fill="#34D399"
      />
      <path
        d="M20 14.5V28.3M20 20L23.5 17.5M20 23.5L16.5 21"
        stroke={inverted ? '#064E3B' : '#0D3B2A'}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let displayMsg = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed.error && parsed.operationType) {
          displayMsg = `Database ${parsed.operationType} permission check (${parsed.path || 'record'}): ${parsed.error}`;
        }
      } catch {
        // plain error message
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F8FAF9] dark:bg-[#09120E]">
          <div className="max-w-lg w-full bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 rounded-xl p-8 space-y-4">
            <div className="flex items-center gap-3">
              <BrandLogo size={36} />
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                AgroShield AI Recovery
              </h1>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {displayMsg}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
