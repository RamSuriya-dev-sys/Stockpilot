import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let msg = error.message || 'An unexpected application error occurred.';
    if (msg.startsWith('{') && msg.includes('"operationType"')) {
      try {
        const parsed = JSON.parse(msg) as { error?: string; operationType?: string; path?: string };
        msg = `Database ${parsed.operationType || 'operation'} failed on ${parsed.path || 'record'}: ${parsed.error || 'Insufficient permissions.'}`;
      } catch {
        // leave raw
      }
    }
    return { hasError: true, message: msg };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('StockPilot ErrorBoundary caught:', error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-[#142D4E] mb-2">Something went wrong</h2>
            <p className="text-sm text-slate-600 mb-6 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#142D4E] text-white text-sm font-medium rounded-lg hover:bg-[#1E3F6B] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Try again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
