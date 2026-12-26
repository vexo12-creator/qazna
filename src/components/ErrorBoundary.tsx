import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorText: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, errorText: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorText: error.message || 'Kutilmagan xatolik yuz berdi.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090909] text-[#F5F5F5] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-[#151515] border border-[#242424] p-7 text-center">
            <h1 className="font-display text-2xl font-semibold mb-2">Sahifada xatolik</h1>
            <p className="text-sm text-[#888888] mb-6">
              Ma’lumotlarni yuklashda muammo yuzaga keldi. Sahifani qayta yuklab ko‘ring.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#E7B94D] px-5 py-3 text-sm font-semibold text-[#090909] hover:bg-[#F3CC6C] transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              Qayta yuklash
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
