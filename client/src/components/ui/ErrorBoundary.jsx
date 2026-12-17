import { Component } from 'react';
import { AuroraBackground } from './AuroraBackground';
import { BrandLogo } from './BrandLogo';
import { Button } from './Button';
import { Card, CardContent } from './Card';

/**
 * Top-level React error boundary preventing silent white-screen crashes on lazy/runtime errors.
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-12">
          <AuroraBackground />
          <div className="w-full max-w-md space-y-6 text-center">
            <BrandLogo to="/" className="mx-auto" />
            <Card glass>
              <CardContent className="pt-7 space-y-4">
                <h1 className="text-xl font-semibold text-white">Something went wrong</h1>
                <p className="text-sm text-slate-400">{this.state.errorMessage}</p>
                <Button onClick={this.handleReload} className="w-full">
                  Reload Application
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
