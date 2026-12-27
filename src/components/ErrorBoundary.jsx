import React from 'react';

export class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null, errorInfo: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true };
    }

    componentDidCatch(error, errorInfo) {
        this.setState({ error, errorInfo });
        console.error("Uncaught error:", error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="p-8 bg-slate-900 text-white min-h-screen">
                    <h1 className="text-2xl text-red-500 font-bold mb-4">Something went wrong.</h1>
                    <pre className="bg-slate-950 p-4 rounded text-xs font-mono overflow-auto mb-4">
                        {this.state.error && this.state.error.toString()}
                    </pre>
                    <pre className="bg-slate-950 p-4 rounded text-xs font-mono overflow-auto opacity-50">
                        {this.state.errorInfo && this.state.errorInfo.componentStack}
                    </pre>
                    <button onClick={() => window.location.reload()} className="bg-blue-600 px-4 py-2 rounded">Reload</button>
                </div>
            );
        }
        return this.props.children;
    }
}
