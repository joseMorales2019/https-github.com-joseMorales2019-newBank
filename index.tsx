
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

// Silence Vite HMR connection logs and general debug logs
if (typeof window !== 'undefined') {
  const originalLog = console.log;
  const originalDebug = console.debug;
  
  console.log = (...args) => {
    if (typeof args[0] === 'string' && (args[0].includes('[vite] connecting...') || args[0].includes('[vite] connected.'))) {
      return;
    }
    originalLog(...args);
  };

  console.debug = (...args) => {
    // Silence all debug logs
    return;
  };
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
