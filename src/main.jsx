import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { ErrorBoundary } from './components/ErrorBoundary';

console.log("Main.jsx: Rendering App immediately...");

const Root = import.meta.env.DEV && new URLSearchParams(location.search).get('lab') === 'continuous'
    ? React.lazy(() => import('./components/prototypes/ContinuousLab'))
    : App;

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <ErrorBoundary>
            <React.Suspense fallback={null}><Root /></React.Suspense>
        </ErrorBoundary>
    </React.StrictMode>,
);
