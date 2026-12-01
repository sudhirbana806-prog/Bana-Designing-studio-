import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'अप्रत्याशित त्रुटि हुई।',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let parsedReason = this.state.errorMessage;
    try {
      const parsed = JSON.parse(this.state.errorMessage) as { error?: string; operationType?: string };
      if (parsed && parsed.error) {
        parsedReason = parsed.error.includes('permission')
          ? 'इस डेटा को देखने या बदलने की अनुमति नहीं है। कृपया अधिकृत खाते से साइन इन करें।'
          : parsed.error;
      }
    } catch {
      // Plain message
    }

    return (
      <div className="min-h-screen bg-[#FAF9F7] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E5E3DD] rounded-2xl p-6 space-y-4 text-center shadow-sm">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-semibold text-[#18181B]">ऐप में तकनीकी समस्या आई</h1>
          <p className="text-xs text-[#52525B] leading-relaxed">{parsedReason}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>ऐप दोबारा लोड करें</span>
          </button>
        </div>
      </div>
    );
  }
}
