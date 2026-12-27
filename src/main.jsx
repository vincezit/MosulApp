import { IS_DEMO_MODE } from './utils/demoSandbox.js'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { ErrorBoundary } from './components/ErrorBoundary';

console.log("Main.jsx: Rendering App immediately...");

const Root = import.meta.env.DEV && new URLSearchParams(location.search).get('lab') === 'continuous'
    ? React.lazy(() => import('./components/prototypes/ContinuousLab'))
    : App;

if (!IS_DEMO_MODE && import.meta.env.PROD && 'serviceWorker' in navigator) {
    const base = import.meta.env.BASE_URL;
    window.addEventListener('load', () => navigator.serviceWorker.register(base + 'sw.js', { scope: base }));
}

if (!IS_DEMO_MODE || window.top !== window) ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <ErrorBoundary>
            <React.Suspense fallback={null}><Root /></React.Suspense>
        </ErrorBoundary>
    </React.StrictMode>,
);
