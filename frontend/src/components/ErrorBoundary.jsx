import { Component } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="erp-card p-6 sm:p-8 text-center space-y-3 border border-red-200 bg-red-50/40">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-red-100 text-red-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-[#1D1D1F]">Unable to render this view</h2>
          <p className="text-xs text-[#6E6E73] max-w-md mx-auto">
            {this.state.error?.message || 'An unexpected UI error occurred.'}
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ error: null });
              this.props.onReset?.();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0062C4]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Reload View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
